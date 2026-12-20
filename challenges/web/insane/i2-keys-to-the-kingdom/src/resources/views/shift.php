<?php
use function Klyuchnitsa\Ui\{escape, icon};

$tabs = ['papers' => 'Материалы', 'restore' => 'Реконструкция', 'balance' => 'Сверка'];
$operations = ['receipt' => 'Запись квитанции', 'keys' => 'Передача ключей', 'address' => 'Адрес в указателе',
    'seal' => 'Опломбирование', 'audit' => 'Виза кассира'];
$token = '<input type="hidden" name="_token" value="' . escape($csrf) . '">';
$selectOptions = static function (array $options, $selected = '') {
    foreach ($options as $value => $label) {
        echo '<option value="' . escape($value) . '"' . ((string) $value === $selected ? ' selected' : '') . '>' . escape($label) . '</option>';
    }
};
?>
<div class="shift-desk">
<header class="page-heading">
    <div><h1>Две квитанции на ячейку № 214</h1>
    <p class="page-description">В 17:55 Вера Лис и Марк Ярош предъявили квитанции. В указателе кассы числится одна карточка. Выдача ключей приостановлена до сверки.</p></div>
</header>
<nav class="record-tabs shift-tabs" aria-label="Дело о ячейке 214">
    <?php foreach ($tabs as $key => $label): ?><a href="/shift?tab=<?= $key ?>"<?= $key === $tab ? ' aria-current="page"' : '' ?>><?= escape($label) ?></a><?php endforeach; ?>
</nav>
<?php if ($error): ?><p class="error-summary" role="alert"><?= escape($error) ?></p><?php endif; ?>
<?php require __DIR__ . '/shift/' . $tab . '.php'; ?>
</div>
