<?php

// All references are stable for this instance, including after a flag rotation.
$id = static fn (string $prefix, string $name): string => $prefix . '-' .
    strtoupper(substr(hash_hmac('sha256', "shift-214/$prefix/$name", $caseKey), 0, 8));
$plateA = $id('P', 'west');
$plateB = $id('P', 'east');
$ref = static fn (string $name): string => $id('D', $name);
$seal = static fn (string $name): string => $id('K', $name);
$receiptA = $id('Q', 'west');
$receiptB = $id('Q', 'east');
$old = $id('B', 'opening');
$late = $id('B', 'handoff');
$addresses = ['17/214' => 'Озёрный зал', '31/214' => 'Речной зал'];
$receipts = [
    $receiptA => ['name' => 'Вера Лис', 'office' => '04', 'number' => '214'],
    $receiptB => ['name' => 'Марк Ярош', 'office' => '17', 'number' => '214'],
];

$opening = [
    $plateA => ['address' => '04/214', 'receipt' => $id('Q', 'previous-west'),
        'seal' => $seal('old-west'), 'keys' => 2, 'head' => $ref('start-west')],
    $plateB => ['address' => '17/214', 'receipt' => $receiptB,
        'seal' => $seal('old-east'), 'keys' => 2, 'head' => $ref('start-east')],
];
// The references describe causality. Desk times are local readings.
$events = [];
$record = static function ($name, $plate, $previous, $witness, $desk, $time, $kind, $value)
    use (&$events, $ref): void {
    $events[$ref($name)] = ['plate' => $plate, 'previous' => $ref($previous),
        'witness' => $witness === null ? null : $ref($witness), 'desk' => $desk,
        'time' => $time, 'kind' => $kind, 'value' => $value];
};
$record('west-receipt', $plateA, 'start-west', null, 'Касса 04', '17:53', 'receipt', $receiptA);
$record('east-receipt', $plateB, 'start-east', null, 'Касса 17', '17:41', 'receipt', $receiptB);
$record('west-seal', $plateA, 'west-receipt', 'east-receipt', 'Экспедиция', '17:46', 'seal', $seal('west'));
$record('east-keys', $plateB, 'east-receipt', null, 'Касса 17', '17:43', 'keys', -1);
$record('west-index', $plateA, 'west-seal', 'east-keys', 'Импорт', '17:39', 'address', '17/214');
$record('east-seal', $plateB, 'east-keys', 'west-seal', 'Экспедиция', '17:48', 'seal', $seal('east'));
$record('west-keys', $plateA, 'west-index', 'east-seal', 'Касса 04', '17:57', 'keys', 1);
$record('east-stamp', $plateB, 'east-seal', 'west-index', 'Касса 17', '17:47', 'audit', 'Подпись кассира');
// These working copies have valid predecessor references but were superseded.
$record('west-proof', $plateA, 'west-seal', 'east-keys', 'Импорт', '17:40', 'address', '31/214');
$record('west-proof-keys', $plateA, 'west-proof', null, 'Касса 04', '17:58', 'keys', 1);
$record('east-spare', $plateB, 'east-keys', null, 'Экспедиция', '17:49', 'seal', $seal('spare'));
$record('east-proof', $plateB, 'east-spare', null, 'Касса 17', '17:48', 'audit', 'Подпись кассира');
ksort($events, SORT_STRING);

return [
    'receipts' => $receipts, 'addresses' => $addresses,
    'plan' => [$plateB => '17/214', $plateA => '31/214'],
    'closing' => [$plateB => $ref('east-stamp'), $plateA => $ref('west-keys')],
    'inventory' => ['17/214' => 1, '31/214' => 3],
    'snapshots' => [
        $late => ['label' => 'Передача смены · 17:55', 'rows' => [
            $plateA => ['address' => '17/214', 'receipt' => $receiptA,
                'seal' => $seal('west'), 'keys' => 3, 'head' => $ref('west-keys')],
        ]],
        $old => ['label' => 'Открытие касс · 09:00', 'rows' => $opening],
    ],
    'journal' => $events,
];
