<?php $cfg = siteConfig(); ?>
<h1>О системе</h1>
<p class="lead">Параметры установленного экземпляра справочного портала.</p>
<ul><li><b>Редакция:</b> <?= esc($cfg['edition']) ?></li><li><b>Версия:</b> <?= esc($cfg['version']) ?></li><li><b>Активный профиль:</b> <?= esc($cfg['profile']) ?></li><li><b>Язык:</b> <?= esc($cfg['language']) ?></li><li><b>Статей на страницу:</b> <?= (int)$cfg['items_per_page'] ?></li></ul>
<p>Порядок наследования общих и локальных параметров описан в <a href="/?page=admin-install.php">памятке по установке</a>.</p>
