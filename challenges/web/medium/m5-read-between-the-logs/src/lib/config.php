<?php
// Layered instance configuration: base defaults, then the stable active branch profile.
function siteConfig(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $cfg = ['title' => 'Читальня', 'support_ext' => '214', 'items_per_page' => 20,
        'language' => 'ru', 'edition' => 'Корпоративная', 'profile' => 'default', 'version' => '1.8.0'];
    $root = getenv('PROFILE_DIR') ?: '/etc/chitalnya/profiles';
    foreach (['base.conf', 'active.conf'] as $name) {
        $ini = @parse_ini_file($root . '/' . $name, true);
        if (!is_array($ini)) continue;
        foreach (['title', 'support_ext', 'items_per_page', 'language', 'edition'] as $key) {
            if (isset($ini['site'][$key]) && $ini['site'][$key] !== '') $cfg[$key] = $ini['site'][$key];
        }
        if (isset($ini['profile']['name'])) $cfg['profile'] = $ini['profile']['name'];
        if (isset($ini['profile']['version'])) $cfg['version'] = $ini['profile']['version'];
    }
    return $cfg;
}
