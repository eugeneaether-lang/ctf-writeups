<?php
require '/var/www/lib/view.php';
$frames = [
    '17' => ['proj-office.jpg', 'Офисный коридор со стеклянными дверями и кадками у стены', 'Дверные рамы вдоль дорожки, у окна видны листья'],
    '18' => ['proj-parking.jpg', 'Ряды автомобилей между колоннами подземной стоянки', 'Бетонные колонны с жёлтыми отметками, указатель под потолком'],
    '19' => ['proj-warehouse.jpg', 'Высокие складские стеллажи по обе стороны проезда', 'Коробки на верхних полках, над проходом ряд точечных светильников'],
];
$index = ['А' => '18', 'Б' => '17', 'В' => '19'];
$body = header_bar(true) . '<main class="wrap contact"><h1>Контактный лист</h1><p>Съёмка «Светоча». При вёрстке альбома перепутаны подписи двух кадров.</p><h2>Оригиналы</h2><div class="contact-grid">';
foreach ($frames as $id => [$file, $label]) {
    $body .= '<figure><img src="/assets/contact/' . $file . '" alt="' . $label . '"><figcaption>Кадр ' . $id . ' · <a href="/assets/contact/' . $file . '" aria-label="Открыть кадр ' . $id . ' в полном размере">Оригинал</a></figcaption></figure>';
}
$body .= '</div><form method="post"><h2>Фрагменты альбома</h2><div class="contact-grid">';
$correct = true;
foreach ($index as $slot => $id) {
    [$file, , $detail] = $frames[$id];
    $input = 'frame_' . $slot;
    $choice = $_POST[$input] ?? '';
    $correct = $correct && $choice === $id;
    $body .= '<figure><div class="crop"><img src="/assets/contact/' . $file . '" alt="' . $detail . '"></div><figcaption><label>Фрагмент ' . $slot . ' <select name="' . $input . '" required><option value="">Кадр…</option>';
    foreach (array_keys($frames) as $number) {
        $body .= '<option' . ((string)$number === $choice ? ' selected' : '') . '>' . $number . '</option>';
    }
    $body .= '</select></label></figcaption></figure>';
}
$body .= '</div><button>Проверить подписи</button></form>';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$correct) http_response_code(422);
    $body .= '<p role="status">' . ($correct ? 'Подписи восстановлены. Альбом готов к выпуску.' : 'Подписи не совпали.') . '</p>';
}
echo page('Контактный лист', $body . '</main>' . footer_bar());
