const $ = selector => document.querySelector(selector)
const search = $('input[type=search]')
const url = new URL(location.href)
let saved = new Set()

function loadSaved() {
  try {
    saved = new Set(JSON.parse(localStorage.getItem('wiki-saved') || '[]'))
  } catch { /* Keep the in-memory selection when storage is disabled. */ }
  update()
}

function update() {
  for (const button of document.querySelectorAll('.bookmark')) {
    const active = saved.has(button.dataset.id)
    button.setAttribute('aria-pressed', active)
    button.title = active ? 'Убрать из избранного' : 'В избранное'
  }
  if (!search) return
  const view = $('#catalog').dataset.view
  const query = search.value.toLowerCase().trim()
  const grid = view === 'grid' && !query
  if ($('.grid')) {
    $('.grid').hidden = !grid
    $('#heading').textContent = grid ? 'Направления' : 'Результаты'
  }
  $('.list').hidden = grid
  let found = 0
  for (const row of document.querySelectorAll('.row')) {
    const text = (row.textContent + ' ' + row.dataset.search).toLowerCase().replace(/\s+/g, ' ')
    row.hidden = !text.includes(query) || (view === 'saved' && !saved.has(row.querySelector('button').dataset.id))
    if (!row.hidden) found++
  }
  $('output').textContent = grid ? '' : found
  $('.empty').hidden = !!found
  if (!found) $('.empty').textContent = view === 'saved' && !query
    ? 'В избранном пока нет райтапов. Нажмите на закладку рядом с названием.'
    : 'Ничего не найдено. Попробуйте другое название или код.'
}

document.addEventListener('click', event => {
  const button = event.target.closest('.bookmark')
  if (!button) return
  const id = button.dataset.id
  if (saved.has(id)) saved.delete(id)
  else saved.add(id)
  try { localStorage.setItem('wiki-saved', JSON.stringify([...saved])) } catch {}
  update()
})

if (search) {
  search.value = url.searchParams.get('q') || ''
  search.oninput = () => {
    if (search.value) url.searchParams.set('q', search.value)
    else url.searchParams.delete('q')
    history.replaceState(null, '', url)
    update()
  }
  document.addEventListener('keydown', event => {
    if (event.key === '/' && document.activeElement !== search && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      search.focus()
    }
  })

  // Revalidate server markup without replacing the search box or losing its focus.
  let original = $('#catalog').innerHTML
  async function refresh() {
    if (document.hidden) return
    try {
      const response = await fetch(location.href, { cache: 'no-cache' })
      if (!response.ok) return
      const page = new DOMParser().parseFromString(await response.text(), 'text/html')
      const next = page.querySelector('#catalog')
      if (!next || next.innerHTML === original) return
      original = next.innerHTML
      $('#catalog').replaceWith(next)
      $('#stats').replaceWith(page.querySelector('#stats'))
      update()
    } catch { /* Keep showing the previous list while offline. */ }
  }
  setInterval(refresh, 30000)
  document.addEventListener('visibilitychange', refresh)
  addEventListener('storage', loadSaved)
}

const toc = $('.toc')
if (toc) {
  if (matchMedia('(max-width: 1000px)').matches) toc.open = false
  const headings = [...document.querySelectorAll('article h2')]
  function markSection() {
    const current = headings.findLast(el => el.getBoundingClientRect().top <= 80) || headings[0]
    for (const link of toc.querySelectorAll('a')) {
      if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
  }
  addEventListener('scroll', markSection, { passive: true })
  markSection()
}
addEventListener('pageshow', loadSaved)
loadSaved()
