<?php

namespace Klyuchnitsa\Ui;

function escape($value)
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function url($path, array $query = [])
{
    $query = array_filter($query, function ($value) { return $value !== '' && $value !== null; });
    return $path . ($query ? '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
}

function initials($name)
{
    $words = preg_split('/\s+/u', trim(str_replace(['«', '»', '"'], '', $name)));
    return mb_strtoupper(mb_substr($words[0], 0, 1) . (isset($words[1]) ? mb_substr($words[1], 0, 1) : ''));
}

function statusLabel($status)
{
    $labels = ['active' => 'В работе', 'new' => 'Новый', 'archived' => 'В архиве'];
    return isset($labels[$status]) ? $labels[$status] : 'Не указан';
}

function companyMeta(array $client)
{
    return implode(' · ', array_filter([$client['industry'], $client['city']], function ($value) { return $value !== ''; }));
}

function clientCountLabel($count)
{
    return $count % 10 === 1 && $count % 100 !== 11 ? 'клиента' : 'клиентов';
}

function dateLabel($value, $withYear = false)
{
    if (!$value) { return 'Не назначен'; }
    $date = new \DateTimeImmutable($value);
    $months = [1 => 'янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    return $date->format('j') . ' ' . $months[(int) $date->format('n')] . ($withYear ? ' ' . $date->format('Y') : '');
}

function icon($name, $class = '')
{
    $paths = [
        'search' => '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
        'plus' => '<path d="M12 5v14M5 12h14"/>',
        'arrow-left' => '<path d="m10 5-7 7 7 7M3 12h18"/>',
        'arrow-right' => '<path d="m14 5 7 7-7 7M21 12H3"/>',
        'chevron' => '<path d="m6 9 6 6 6-6"/>',
        'sort' => '<path d="M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4"/>',
        'edit' => '<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/>',
        'mail' => '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
        'phone' => '<path d="m8 3 3 5-3 3a15 15 0 0 0 5 5l3-3 5 3v3c0 1-1 2-2 2A18 18 0 0 1 3 5c0-1 1-2 2-2Z"/>',
        'calendar' => '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
        'check' => '<path d="m5 12 4 4L19 6"/>',
        'close' => '<path d="m6 6 12 12M6 18 18 6"/>',
        'eye' => '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
        'logout' => '<path d="M10 4H4v16h6m5-13 5 5-5 5M9 12h11"/>',
        'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
        'folder' => '<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    ];
    return '<svg class="icon ' . escape($class) . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . (isset($paths[$name]) ? $paths[$name] : '') . '</svg>';
}

function field(array $values, array $errors, $name, $label, array $options = [])
{
    $type = isset($options['type']) ? $options['type'] : 'text';
    $required = !empty($options['required']);
    $value = isset($values[$name]) ? $values[$name] : '';
    $error = isset($errors[$name]) ? $errors[$name] : '';
    $attrs = '';
    foreach (['autocomplete', 'maxlength', 'min', 'max', 'inputmode'] as $attr) {
        if (isset($options[$attr])) { $attrs .= ' ' . $attr . '="' . escape($options[$attr]) . '"'; }
    }
    echo '<div class="field' . (!empty($options['wide']) ? ' field--wide' : '') . '">';
    echo '<label for="' . escape($name) . '">' . escape($label) . ($required ? ' <span class="required" aria-hidden="true">*</span>' : '') . '</label>';
    echo '<input id="' . escape($name) . '" name="' . escape($name) . '" type="' . escape($type) . '" value="' . escape($value) . '"' . ($required ? ' required' : '') . $attrs;
    if ($error) { echo ' aria-invalid="true" aria-describedby="' . escape($name) . '-error"'; }
    echo '>';
    if ($error) { echo '<p class="field-error" id="' . escape($name) . '-error">' . escape($error) . '</p>'; }
    echo '</div>';
}
