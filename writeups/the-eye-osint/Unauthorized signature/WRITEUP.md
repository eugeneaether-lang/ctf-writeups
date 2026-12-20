# Unauthorized signature

`#osint` `#web` `#investigation`

**Флаг:** `DataCity{a9ac1a043a5d7029c8ac747e550dc29bea890f85dfd1e90cc0adbf806104dd2a}`

## Решение

В поддержку приходит письмо без цифровой подписи якобы от внутреннего администратора. В его полях `Authentication-Results` записаны `spf=none`, `dkim=none`, `dmarc=fail` - повод усомниться в легитимности. Согласно заданию один из ресурсов письма ведет на сторонний сайт с признаками компрометации. Исследуем письмо подробнее:

![Unauthorized signature · иллюстрация 1](assets/01.webp)

![Unauthorized signature · иллюстрация 2](assets/02.webp)

Используем [https://mxtoolbox.com/](https://mxtoolbox.com/) для удобного чтения заголовков:

![Unauthorized signature · иллюстрация 3](assets/03.webp)

![Unauthorized signature · иллюстрация 4](assets/04.webp)

В поле отправитель адрес подделан на `admin@toyota.com`. Путь доставки:

- `notice-app-06[.]mailrelay-7f3a2[.]in` - источник
- `queue-worker-17[.]mailrelay-7f3a2[.]in` - внутр. очередь
- `smtp-out-03[.]mailrelay-7f3a2[.]in` (**92\[.\]207\[.\]4\[.\]157**) - выходной шлюз с признаками вредоносной активности

![Unauthorized signature · иллюстрация 5](assets/05.webp)

- `edge-eu2[.]mailfilter-0d8c41[.]in` - пограничный фильтр
- доставка на ящик `support@toyota.com` Ни один из указанных доменов не является активным и скомпрометированным. Следует исследовать письмо подробнее, например, прочитать его HTML-содержимое и извлечем иные URL/домены:

![Unauthorized signature · иллюстрация 6](assets/06.webp)

Находим `tracking pixel`:

```text
<img src="https://velin-archive.xyz/images/.cache/receipt.gif?
c=8c47e2b9&amp;m=6f2d9a01b83e4027" width="1" height="1" border="0" alt="" aria-hidden="true" style="display:block;width:1px;height:1px;max-height:1px;border:0;opacity:0;overflow:hidden;">
```

> **Признаки tracking pixel - изображение размером 1×1 и скрытое оформление.**
>
> Совпадение `m` с `X-Notification-ID` связывает ресурс с экземпляром письма. В раздатке это фиксированное значение для всех игроков, а не персональный идентификатор участника.

Исследуем данный ресурс подробнее:

![Unauthorized signature · иллюстрация 7](assets/07.webp)

![Unauthorized signature · иллюстрация 8](assets/08.webp)

Ресурс выглядит легитимным, однако, учитывая то, что его ресурсы содержат пиксель для отслеживания активности открытия письма, делаем вывод о том, что это искомый скомпрометированный ресурс для дальнейшего изучения. Теперь предстоит найти место закрепления нарушителя. На главной странице особым образом выделяются следующие элементы:

- `Greetings from APT58)` - публикация от группировки с вымогательской запиской и кошельком;

![Unauthorized signature · иллюстрация 9](assets/09.webp)

- подборка `Город после дождя` с повреждённым превью, номером `VA-271` и заданием `CS-271-6F2D9A01`.

![Unauthorized signature · иллюстрация 10](assets/10.webp)

Первая карточка ценной информации нам не дает и криптокошелек (его анализ) `1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` ни к результативному чему не приведет. Группировка является выдуманной (или, возможно, недавно созданной:D)

Метаданные картинок тоже результата не дают. Окна входа/регистрации являются заглушками. Следующим разумным путем будет попытка исследования открытых материалов, например изучение того же пути с картинками, где лежал `tracking pixel`.

![Unauthorized signature · иллюстрация 11](assets/11.webp)

Рассмотрим по пути `https://velin-archive.xyz/status/` текущее состояние коллекции в `https://velin-archive.xyz/status/image-audit.txt`:

![Unauthorized signature · иллюстрация 12](assets/12.webp)

Вместо изображения сервис получил HTML. При этом отчёт не раскрывает имя PHP-файла. Он даёт координату ресурса в каталоге и время наблюдения, необходимые для восстановления адреса.

Поле `Normalization` относится только к дополнительной проверке совпадения ответа. Размер и SHA-256 в аудите рассчитаны от нормализованного HTML, поскольку nonce и CSRF меняются между запросами. Для восстановления адреса достаточно листа, ячейки и времени наблюдения.

В паспорте коллекции `https://velin-archive.xyz/catalog/` объяснено, что адреса зависят от ревизии, таблицы разных ревизий нельзя смешивать, а время действия выгрузки хранится в `export.json`.

Скачиваем индекс и Git bundle, затем проверяем целостность bundle по индексу:

```powershell
curl.exe --fail --silent --show-error -o export-index.json https://velin-archive.xyz/catalog/exports/index.json
curl.exe --fail --silent --show-error -o velin-catalogue.bundle https://velin-archive.xyz/catalog/exports/velin-catalogue.bundle
$index = Get-Content -Raw .\export-index.json | ConvertFrom-Json
$actual = (Get-FileHash .\velin-catalogue.bundle -Algorithm SHA256).Hash.ToLowerInvariant()
$actual -eq $index.history.sha256
git clone .\velin-catalogue.bundle .\velin-history

PS C:\Users\...> $actual -eq $index.history.sha256
True
```

Результат сравнения - `True`. Здесь проверяется согласованность скачанной выгрузки с её индексом, а не независимая цифровая подпись источника. Сам bundle содержит полноценную локальную историю Git, а не только текущие CSV.

![Unauthorized signature · иллюстрация 13](assets/13.webp)

Изучаем историю и метаданные трёх снимков:

```text
git -C .\velin-history log --all --oneline
git -C .\velin-history show HEAD:export.json
git -C .\velin-history show HEAD~1:export.json
git -C .\velin-history show HEAD~2:export.json
```

Получаем:

```json
test> git -C .\velin-history log --all --oneline
1bbbd0e (HEAD -> main, origin/main, origin/HEAD) Import R073: rebuild preview references and retire old aliases
26bfde8 Import R072: restore legacy render aliases for editorial sheets
7291291 Import R071: editorial sheets before preview migration
test> git -C .\velin-history show HEAD:export.json
{
  "schema": "velin.catalogue/2",
  "revision": "R073",
  "effective_at": "2026-11-13T19:10:00Z",
  "encoding": "UTF-8",
  "source": "editorial-export",
  "files": [
    "sheets.csv",
    "asset-aliases.csv",
    "storage-roots.csv"
  ]
}
test> git -C .\velin-history show HEAD~1:export.json
{
  "schema": "velin.catalogue/2",
  "revision": "R072",
  "effective_at": "2026-11-13T18:40:00Z",
  "encoding": "UTF-8",
  "source": "editorial-export",
  "files": [
    "sheets.csv",
    "asset-aliases.csv",
    "storage-roots.csv"
  ]
}
test> git -C .\velin-history show HEAD~2:export.json
{
  "schema": "velin.catalogue/2",
  "revision": "R071",
  "effective_at": "2026-11-13T17:10:00Z",
  "encoding": "UTF-8",
  "source": "editorial-export",
  "files": [
    "sheets.csv",
    "asset-aliases.csv",
    "storage-roots.csv"
  ]
}
```

| Ревизия | Начало действия, UTC | Отношение к наблюдению в 18:44:03 |
| --- | --- | --- |
| R071 | 13.11.2026 17:10:00 | Уже заменена следующей ревизией |
| **R072** | **13.11.2026 18:40:00** | **Действовала в момент наблюдения** |
| R073, текущий HEAD | 13.11.2026 19:10:00 | Появилась после наблюдения |

Выбираем **R072**: это последний снимок, вступивший в силу не позднее наблюдения. В выданном bundle он находится в `HEAD~1`. Дата самого Git-коммита отражает импорт снимка и не заменяет `effective_at`.

Соединим 3 таблицы и восстановим путь:

```text
sheets.csv:         VA-271 + C03 → asset-0271-c
asset-aliases.csv:  asset-0271-c → render-v1 + image-preview
storage-roots.csv:  render-v1 → /resources/images/ + .php
```

Таким образом:

```text
/resources/images/ + image-preview + .php
= /resources/images/image-preview.php
```

Для воспроизведения:

```powershell
$rev = 'HEAD~1'
$sheets = git -C .\velin-history show "${rev}:sheets.csv" | ConvertFrom-Csv
$aliases = git -C .\velin-history show "${rev}:asset-aliases.csv" | ConvertFrom-Csv
$roots = git -C .\velin-history show "${rev}:storage-roots.csv" | ConvertFrom-Csv
$cell = $sheets | Where-Object { $_.sheet_id -eq 'VA-271' -and $_.cell -eq 'C03' }
$alias = $aliases | Where-Object asset_id -eq $cell.asset_id
$storage = $roots | Where-Object storage_id -eq $alias.storage_id
$path = $storage.url_prefix + $alias.object_name + $storage.suffix
$path
```

Открываем найденный адрес:

[https://velin-archive.xyz/resources/images/image-preview.php](https://velin-archive.xyz/resources/images/image-preview.php). Если видна форма WSO, панель найдена. Можно сразу переходить к следующему этапу - поиску публичной сборки и пароля.

![Unauthorized signature · иллюстрация 14](assets/14.webp)

Примечательно то, что тут используется совершенно иной дизайн относительно других версий WSO. Стандартные пароли типа `ghost287`,`admin`,`404`,`r00t`,`root` не подходят. Так как официальные версии WSO публиковались на github, следует попробовать найти форк данного инструмента.

Гугл дорк запросы типа `"wso" "5.0.0" site:github.com` результата не дали, исследуем все на самом гитхабе:

![Unauthorized signature · иллюстрация 15](assets/15.webp)

Наиболее подходящим публичным вариантом является форк `https://github.com/bttst/wso-5.0.0`:

![Unauthorized signature · иллюстрация 16](assets/16.webp)

Изучим структуру шелла `https://github.com/bttst/wso-5.0.0/blob/master/php/wso/wso-5.0.0.php`:

![Unauthorized signature · иллюстрация 17](assets/17.webp)

Сверка пароля идет по MD5 хешу. Попробуем узнать пароль с использованием радужных таблиц и публичных сервисов (`https://crackstation.net/`):

![Unauthorized signature · иллюстрация 18](assets/18.webp)

Пароль - `dudka`. Воспользуемся паролем для входа в панель шелла:

![Unauthorized signature · иллюстрация 19](assets/19.webp)

> **функционал шелла урезан в целях безопасности и отл**

Изучим доступное окружение на предмет следов нарушителя:

![Unauthorized signature · иллюстрация 20](assets/20.webp)

Найдем следующий файл `support-request.txt`:

![Unauthorized signature · иллюстрация 21](assets/21.webp)

В квитанции указаны автор `bttst`, проект `wso-5.0.0`, тема `VLN-17`, обращение `SR-2048`, статус **CLOSED**, даты и способ доставки через `@relaypress_archive_bot`. `Lookup key` даёт доступ к сохранённому экспорту; ниже приведена полная команда извлечения.

![Unauthorized signature · иллюстрация 22](assets/22.webp)

Клиент перенёс тему, столкнулся с неверным относительным путём запроса, исправил его по ответу сопровождающего и закрыл обращение. Квитанция оставалась в рабочей папке темы и попала вместе с артефактами развёртывания на связанный сервер. **RelayPress - архив закрытых обращений поддержки bttst.** Он нужен для повторной доставки выгрузок и не управляет Velin. Передача ключа означает передачу доступа к этому экспорту, а не подтверждение личности его держателя.

Открываем бота и указываем `/start`, который показывает справку, но не выдаёт номер записи или ключ. Отправляем **полную команду из квитанции**:

![Unauthorized signature · иллюстрация 23](assets/23.webp)

```text
/ticket SR-2048 <LOOKUP_KEY>
```

`<LOOKUP_KEY>` здесь обозначает значение из строки `Lookup key:`

![Unauthorized signature · иллюстрация 24](assets/24.webp)

| Вложение | Что из него узнаём |
| --- | --- |
| `conversation.txt` | Диагностика локального 404, подтверждение исправления и закрытие обращения |
| `theme-report.txt` | Размер импортированного ZIP и инвентаризация исходных CSS/JS с полными SHA-256 |

![Unauthorized signature · иллюстрация 25](assets/25.webp)

Бот отправляет документы исходными байтами и указывает SHA-256 в подписях. Это позволяет проверить сохранённый файл.

В `conversation.txt` клиент сообщает о переносе темы. Он скопировал старые вендор-файлы, переименовал CSS и JS при оформлении и передал их в бинарном режиме без редактирования. В импортном журнале сохранился размер ZIP, но самого архива на его рабочей машине уже нет.

Поддержка обнаружила запрос на старый путь коннектора; после изменения локальной настройки клиент подтвердил исправление. Дальнейшее сопоставление - задача аналитика из условия: получить публичный эталон, соответствующий сохранённой инвентаризации, и зафиксировать его байты.

В `theme-report.txt` остаются точные ориентиры:

```text
Staging archive size: 29449 bytes (retained import-log entry)
UI component label: 1.01
DOM class at failed listing: jqueryFileTree
Script bytes: 3805
Script SHA-256: 52a43ec493b0c049b60e600a844457507d12e06a0659f0dbeae5ef30815b4649
Stylesheet bytes: 5787
Stylesheet SHA-256: e6d62a22a325913dcebee5f2e0733881526be8260eddef1a2e4deb93ee24ac57
Stylesheet line endings: CRLF (measured before transport)
```

Имена `/theme/vendor/tree-ui.js` и `tree-style.css` локальные. Искать надо происхождение компонента по `jqueryFileTree` и версии `1.01`, а не точно такой переименованный файл на другом сервере.

Далее ищем первоначальный источник, ниже примеры поисковых запросов:

```text
"jqueryFileTree" "1.01"
"jqueryFileTree" "1.01" -site:github.com
"jQuery File Tree" "A Beautiful Site"
site:abeautifulsite.net "File Tree"
```

Результаты могут отличаться по времени и региону. В качестве воспроизводимой контрольной точки существует [публичная копия исходника, опубликованная KensoDev](https://gist.github.com/KensoDev/2406013). В её заголовке указаны версия `1.01`, Cory S.N. LaViska, A Beautiful Site и старый адрес `http://abeautifulsite.net/notebook.php?article=58`.

Эти данные позволяют связать техническое имя с проектом jQuery File Tree и исходным сайтом. Они ещё не выбирают правильный ZIP: тот же код многократно копировали и перепаковывали. Название версии и совпадение JS не заменяют проверку исходной поставки.

![Unauthorized signature · иллюстрация 26](assets/26.webp)

Нужно исследовать прежние адреса проекта, включая поддомен `labs.abeautifulsite.net`. Это можно сделать через историю страниц, поиск архивных URL или [waybackurls](https://github.com/tomnomnom/waybackurls).

```text
printf '%s\n' 'abeautifulsite.net' | waybackurls | rg -i 'jquery[-.]?filetree'
```

Она собирает известные архиву URL; наличие адреса не гарантирует доступность тела ответа. Промежуточный источник - [снимок индекса каталога](https://web.archive.org/web/20140921025452id_/http://labs.abeautifulsite.net:80/archived/jquery-fileTree/). Из него восстанавливаем имя `jquery.fileTree-1.01.zip` и URL:

```text
http://labs.abeautifulsite.net/archived/jquery-fileTree/jquery.fileTree-1.01.zip
```

Теперь проверим, какие копии этого ZIP сохранил Wayback Machine. Для этого открываем в браузере [историю файла в CDX](https://web.archive.org/cdx/search/cdx?url=labs.abeautifulsite.net%2Farchived%2Fjquery-fileTree%2Fjquery.fileTree-1.01.zip&output=json&filter=statuscode%3A200&fl=timestamp%2Coriginal%2Cmimetype%2Cdigest&collapse=digest).

CDX - это список сохранённых ответов Wayback. В ссылке уже указан найденный адрес ZIP. Результат открывается как обычный текст.

![Unauthorized signature · иллюстрация 27](assets/27.webp)

Первая строка содержит названия полей. Затем идут две записи об одном файле:

| Поле | Первая запись |
| --- | --- |
| `timestamp` - время сохранения, UTC | `20120519143235`: 19 мая 2012, 14:32:35 |
| `original` - исходный адрес | `http://labs.abeautifulsite.net/archived/jquery-fileTree/jquery.fileTree-1.01.zip` |
| `mimetype` - тип файла | `application/zip` |
| `digest` - отпечаток сохранённого содержимого | `IIR4LFOYHDZVKHZQGVVKEFEEMN57OM3T` |

| Поле | Вторая запись |
| --- | --- |
| `timestamp` - время сохранения, UTC | `20160813193500`: 13 августа 2016, 19:35:00 |
| `original` - исходный адрес | Тот же адрес |
| `mimetype` - тип файла | `application/zip` |
| `digest` - отпечаток сохранённого содержимого | `IOFMIKFO2AEXQGYCDTOTHTHZ6AETQ2BG` |

Адрес одинаковый, а отпечатки разные. Значит, под именем `jquery.fileTree-1.01.zip` в архиве сохранились два разных файла. Одного названия и версии `1.01` для выбора недостаточно: нужно скачать обе копии и сравнить их с `theme-report.txt` из бота. Даты здесь относятся к сохранению Wayback, а не к выпуску версии компонента.

Далее скачиваем две архивные копии - открываем ссылки ниже и сохраняем ZIP. Чтобы не перепутать файлы с одинаковым исходным именем, добавляем к локальным именам время снимка:

| Архивная копия | Ссылка на скачивание | Имя при сохранении |
| --- | --- | --- |
| 2012 год | [Скачать ZIP из снимка 20120519143235](https://web.archive.org/web/20120519143235id_/http://labs.abeautifulsite.net/archived/jquery-fileTree/jquery.fileTree-1.01.zip) | `jquery.fileTree-1.01-20120519143235.zip` |
| 2016 год | [Скачать ZIP из снимка 20160813193500](https://web.archive.org/web/20160813193500id_/http://labs.abeautifulsite.net/archived/jquery-fileTree/jquery.fileTree-1.01.zip) | `jquery.fileTree-1.01-20160813193500.zip` |

Часть `id_` в ссылках запрашивает сохранённый файл без панели Wayback.

Сравниваем с диагностикой из бота: Открываем папку со скачанными ZIP в **7-Zip File Manager**. Сравниваем точный размер в байтах.

В отчёте бота указано `Staging archive size: 29449 bytes`. У копии 2012 года размер **29 449 байт** - совпадает. У копии 2016 года - **58 353 байта**, поэтому она уже не соответствует импортной записи.

Теперь проверим файлы внутри. Открываем ZIP 2012 года, затем папку `jqueryFileTree`. В ней находятся `jqueryFileTree.css` размером **5 787 байт** и `jqueryFileTree.js` размером **3 805 байт**. Оба значения совпадают с `Stylesheet bytes` и `Script bytes` из диагностики.

Совпадение размера ещё не гарантирует совпадение содержимого. Выделяем **только** `jqueryFileTree.css` и выбираем в меню 7-Zip **Файл → CRC → SHA-256**. Это встроенная проверка архиватора: она считает хеш выбранного файла прямо внутри ZIP.

![Unauthorized signature · иллюстрация 28](assets/28.webp)

Получаем:

```text
e6d62a22a325913dcebee5f2e0733881526be8260eddef1a2e4deb93ee24ac57
```

Это **полностью совпадает** со строкой `Stylesheet SHA-256` из `theme-report.txt`. Таким же способом проверяем `jqueryFileTree.js`: выделяем его и выбираем тот же пункт меню. Полученный SHA-256 тоже совпадает с диагностикой:

```text
52a43ec493b0c049b60e600a844457507d12e06a0659f0dbeae5ef30815b4649
```

Для сравнения открываем ZIP 2016 года. Структура другая: CSS и JS лежат сразу в корне, есть дополнительные файлы и папка `__MACOSX`. Главное различие для нашей проверки - CSS занимает **5 697 байт**, хотя в диагностике указано **5 787**.

![Unauthorized signature · иллюстрация 29](assets/29.webp)

Сводим результаты:

| Что проверяем | В диагностике из бота | ZIP 2012 года | ZIP 2016 года |
| --- | --- | --- | --- |
| Размер самого ZIP | 29 449 байт | **Совпадает** | 58 353 байта - не |
|  |  |  | совпадает |
| Размер CSS | 5 787 байт | **Совпадает** | 5 697 байт - не совпадает |
| Полный SHA-256 CSS | Начинается с `e6d62a22…`, полное значение приведено выше | **Совпадает целиком** | Не совпадает |
| Размер и SHA-256 основного JS | 3 805 байт, `52a43ec4…` | **Совпадают** | Тоже совпадают -этот признак не различает архивы |

Нужная копия - **ZIP из снимка** `20120519143235`. У неё совпали размер архива и оба исходных файла из инвентаризации. Позднюю копию исключаем по размеру ZIP и CSS, даже несмотря на одинаковую версию и совпадение JavaScript.

Теперь нужен хеш **самого выбранного ZIP**. В 7-Zip возвращаемся в папку со скачанными файлами, выделяем `jquery.fileTree-1.01-20120519143235.zip` и снова выбираем **Файл → CRC → SHA-256**. В окне результата должны быть имя ZIP, размер **29 449 байт** и следующий хеш:

![Unauthorized signature · иллюстрация 30](assets/30.webp)

```text
a9ac1a043a5d7029c8ac747e550dc29bea890f85dfd1e90cc0adbf806104dd2a
```

Подставляем его в формат флага:

```text
DataCity{a9ac1a043a5d7029c8ac747e550dc29bea890f85dfd1e90cc0adbf806104dd2a}
```
