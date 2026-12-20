<?php if (!empty($errors)): ?>
<div class="error-summary" tabindex="-1" data-error-summary role="alert" aria-labelledby="errors-title">
    <h2 id="errors-title">Проверьте данные</h2>
    <ul><?php foreach ($errors as $name => $message): ?><li><a href="#<?= \Klyuchnitsa\Ui\escape($name) ?>"><?= \Klyuchnitsa\Ui\escape($message) ?></a></li><?php endforeach; ?></ul>
</div>
<?php endif; ?>
