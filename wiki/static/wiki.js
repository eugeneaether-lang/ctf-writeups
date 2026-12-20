const $ = selector => document.querySelector(selector)
const root = $('.brand').pathname
const main = $('#main')
let renderedPath = location.pathname
let saved = new Set()
let search, rows, original, lastRefresh, headings = [], activeSection
const scrollAreas = new ResizeObserver(entries => {
  for (const {target} of entries) {
    if (target.scrollWidth > target.clientWidth) target.tabIndex = 0
    else target.removeAttribute('tabindex')
  }
})

function setBookmark(button) {
  const active = saved.has(button.dataset.id)
  if (button.ariaPressed === String(active)) return
  button.setAttribute('aria-pressed', active)
  button.title = active ? 'Убрать из избранного' : 'В избранное'
}

function loadSaved() {
  try {
    saved = new Set(JSON.parse(localStorage.getItem('wiki-saved') || '[]'))
  } catch { /* Keep in-memory bookmarks when storage is unavailable. */ }
  document.querySelectorAll('.bookmark').forEach(setBookmark)
  filter()
}

function filter() {
  if (!search) return
  const view = $('#catalog').dataset.view
  const query = search.value.toLowerCase().trim()
  const grid = view === 'grid' && !query
  const listLink = $('.switch a:last-child')
  if (listLink && listLink.search !== location.search) listLink.search = location.search
  const list = $('.list')
  if (view === 'grid' && list.hidden !== grid) {
    $('.grid').hidden = !grid
    $('#heading').textContent = grid ? 'Направления' : 'Результаты'
    const links = $('.switch').children
    links[grid ? 0 : 1].setAttribute('aria-current', 'page')
    links[grid ? 1 : 0].removeAttribute('aria-current')
  }
  if (list.hidden !== grid) list.hidden = grid
  if (grid) {
    $('output').textContent = ''
    return
  }
  let found = 0
  for (const {row, id, text} of rows) {
    const hide = !text.includes(query) || (view === 'saved' && !saved.has(id))
    if (row.hidden !== hide) row.hidden = hide
    if (!hide) found++
  }
  if ($('output').textContent !== String(found)) $('output').textContent = found
  $('.empty').hidden = !!found
  if (!found) {
    const message = view === 'saved' && !query
      ? 'В избранном пока нет райтапов. Нажмите на закладку рядом с названием.'
      : 'Ничего не найдено. Попробуйте другое название или код.'
    if ($('.empty').textContent !== message) $('.empty').textContent = message
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('.bookmark')
  if (!button) return
  const id = button.dataset.id
  if (saved.has(id)) saved.delete(id)
  else saved.add(id)
  try { localStorage.setItem('wiki-saved', JSON.stringify([...saved])) } catch {}
  setBookmark(button)
  if ($('#catalog')?.dataset.view === 'saved') {
    const visible = [...document.querySelectorAll('.row:not([hidden]) .bookmark')]
    const i = visible.indexOf(button)
    filter()
    const next = visible[i + 1] || visible[i - 1] || $('.empty')
    next.focus()
  }
})

document.addEventListener('keydown', event => {
  if (search && !main.inert && event.key === '/' && document.activeElement !== search &&
      !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
    event.preventDefault()
    search.focus()
  }
})

function markSection() {
  if (!headings.length) return
  const end = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1
  const current = end ? headings.at(-1) : headings.findLast(el => el.getBoundingClientRect().top <= 80) || headings[0]
  if (current === activeSection) return
  activeSection = current
  $('.toc [aria-current]')?.removeAttribute('aria-current')
  $('.toc a[href="#' + current.id + '"]').setAttribute('aria-current', 'location')
}

function restoreSearch() {
  const query = new URLSearchParams(location.search).get('q') || ''
  if (search.value !== query) search.value = query
}

function initPage() {
  scrollAreas.disconnect()
  document.querySelectorAll('article pre, article table').forEach(el => scrollAreas.observe(el))
  search = $('input[type=search]')
  rows = []
  if (search) {
    original = $('#catalog').innerHTML
    rows = [...document.querySelectorAll('.row')].map(row => ({
      row, id: row.querySelector('.bookmark').dataset.id,
      text: (row.textContent + ' ' + row.dataset.search).toLowerCase().replace(/\s+/g, ' ')
    }))
    restoreSearch()
    search.oninput = () => {
      const url = new URL(location.href)
      if (search.value) url.searchParams.set('q', search.value)
      else url.searchParams.delete('q')
      history.replaceState(history.state, '', url)
      filter()
    }
  }
  const toc = $('.toc')
  headings = toc ? [...document.querySelectorAll('article h2')] : []
  if (toc) toc.open = matchMedia('(min-width: 1001px)').matches
  activeSection = null
  loadSaved()
  document.documentElement.classList.remove('filtering')
  requestAnimationFrame(markSection)
}

async function fetchHTML(url, options) {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error(response.status)
  return response.text()
}

function parsePage(html) {
  const page = new DOMParser().parseFromString(html, 'text/html')
  if (!page.querySelector('#main')) throw new Error('Missing page content')
  return page
}

function updateMetadata(page) {
  const tags = 'link[rel=canonical], meta[name=robots], meta[name=description], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]'
  document.title = page.title
  document.head.querySelectorAll(tags).forEach(node => node.remove())
  document.head.append(...page.head.querySelectorAll(tags))
}

function updateCatalog(page) {
  const placeholder = page.querySelector('input[type=search]').placeholder
  if (search.placeholder !== placeholder) search.placeholder = placeholder
  const stats = page.querySelector('#stats')
  if ($('#stats').textContent !== stats.textContent) $('#stats').replaceWith(stats)
  const next = page.querySelector('#catalog')
  if (next.innerHTML === original) return false
  $('#catalog').replaceWith(next)
  return true
}

// Keep native history, scroll restoration, downloads and ordinary links as the fallback.
window.navigation?.addEventListener('navigate', event => {
  const url = new URL(event.destination.url)
  if (!event.canIntercept || event.hashChange || event.downloadRequest !== null || event.formData ||
      event.navigationType === 'reload' || (event.destination.sameDocument && event.navigationType !== 'traverse') ||
      !url.pathname.startsWith(root) || !/^(?:(list|saved|category\/.+|read\/.+)\/)?$/.test(url.pathname.slice(root.length))) return

  event.intercept({async handler() {
    if (url.pathname === renderedPath) {
      if (search) {
        restoreSearch()
        filter()
      }
      return
    }
    // The address has changed, but the previous page is still on screen.
    main.inert = true
    event.signal.onabort = () => { main.inert = false }
    try {
      const html = await fetchHTML(url.pathname, {signal: event.signal})
      if (event.signal.aborted) return
      const page = parsePage(html)
      if (search && page.querySelector('#catalog')) {
        updateCatalog(page)
      } else {
        main.replaceChildren(...page.querySelector('#main').children)
      }
      renderedPath = url.pathname
      lastRefresh = $('#catalog') ? html : null
      updateMetadata(page)
      const current = $('.tab[aria-current]')
      const href = page.querySelector('.tab[aria-current]').getAttribute('href')
      if (current.getAttribute('href') !== href) {
        current.removeAttribute('aria-current')
        $('.tab[href="' + href + '"]').setAttribute('aria-current', 'page')
      }
      initPage()
      main.inert = false
      if (!url.hash) {
        const heading = $('#heading') || $('main h1') || main
        heading.tabIndex = -1
        heading.focus({preventScroll: true})
      }
    } catch {
      if (!event.signal.aborted) location.reload()
    }
  }})
})

// A background update must never win a race with a page change.
async function refresh() {
  const catalog = $('#catalog')
  if (!catalog || document.hidden || window.navigation?.transition) return
  try {
    const html = await fetchHTML(location.pathname, {cache: 'no-cache'})
    if (html === lastRefresh || catalog !== $('#catalog') || window.navigation?.transition) return
    const page = parsePage(html)
    const next = page.querySelector('#catalog')
    if (!next) return
    lastRefresh = html
    const focus = document.activeElement
    if (!updateCatalog(page)) return
    updateMetadata(page)
    initPage()
    if (!focus.isConnected) {
      const target = focus.matches('.bookmark') ? '[data-id="' + CSS.escape(focus.dataset.id) + '"]'
        : (focus.closest('.switch') ? '.switch ' : '') + 'a[href="' + CSS.escape(focus.getAttribute('href')) + '"]'
      const replacement = next.querySelector(target)
      const control = replacement?.offsetWidth ? replacement : search
      control.focus({preventScroll: true})
    }
  } catch { /* Keep the previous list while offline. */ }
}

addEventListener('scroll', markSection, {passive: true})
addEventListener('storage', event => { if (event.key === 'wiki-saved' || event.key === null) loadSaved() })
addEventListener('pageshow', event => { if (event.persisted) loadSaved() })
document.addEventListener('visibilitychange', refresh)
setInterval(refresh, 30000)
initPage()
