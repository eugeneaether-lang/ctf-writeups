# Scriven

`#crypto`

**Флаг:** `DataCity{h0W_m4cH_d1d_1t_c0St_T0_S01v3_th1s_br41nr0t}`

## Решение

Нужно открыть действующую сделку `4419`. Рядом лежит. В `scriven_bundle.zip` есть открытый ключ `notary_pub.pem`, программа `scriven.py`, грамоты в `deeds/` и по 2 файла каждого вида: контрпечать, регистр и итоговая запись.

Начинаем с программы, чтобы узнать, в каком порядке записывались поля и какие значения нужны на входе каждой проверки, но имена файлов не показывают, какие грамоты относятся к нужной сделке.

| Известно | Что получаем дальше | Как проверяем |
| --- | --- | --- |
| RSA-блоки и формула перехода | Упорядоченные цепочки и квитанции | Оба RSA-блока и теги грамот |
| Квитанции | Состояния генератора и 4 последние грамоты | Ошибки укладываются в границы, теги совпадают |
| 14 долей | Контрпечать сделки `4419` | Полином объясняет 12 точек, тег контрпечати совпадает |
| Точки контрпечати и контрольный хеш | Скаляр и номер регистрации | Равенство точек, совпадение хеша |
| 4 столбца регистра | Ключ итоговой записи | Повторная оценка 32 строк и контрольный хеш флага |

## Читаем структуру грамот

Открываем `scriven.py` в текстовом редакторе. Через Ctrl+F находим `def seal_phase1`, `def _seal` и `def open_sealed`. Первая часть файла содержит сигнатуру формата, RSA-блок и `nonce` - значение, которое участвует в шифровании конкретной грамоты. За ними идут шифротекст AES-GCM и тег проверки.

Вызов `aes.update(...)` показывает, что при проверке тега учитываются имя файла, нулевой разделитель и первые 276 байт грамоты. Поэтому сохраняем исходные имена. По `open_sealed` видим, что первые 52 байта расшифрованных данных образуют квитанцию, а последние 48 байт составляют долю, то есть одну запись для восстановления общего секрета.

| Поле | Срез Python | Размер |
| --- | --- | --- |
| Сигнатура | `[0:8]` | 8 |
| RSA-блок | `[8:264]` | 256 |
| Nonce AES-GCM | `[264:276]` | 12 |
| Шифротекст | `[276:-16]` | 100 |
| Тег | `[-16:]` | 16 |

Загружаем грамоты и читаем RSA-блоки как целые числа с порядком байтов big-endian. `RSA.import_key` читает публичные параметры 𝑛, 𝑒. `from_bytes` далее сокращаем до `be`.

```python
from pathlib import Path
from Crypto.PublicKey import RSA
from flint import fmpz_mat, fmpz_mod_ctx, fmpz_mod_mat, fmpz_mod_poly_ctx
from hashlib import sha256
import scriven as pub
be = int.from_bytes
public_key = RSA.import_key(Path("notary_pub.pem").read_bytes())
n, e = public_key.n, public_key.e
files = sorted(Path("deeds").glob("*.vellum"))
blobs = {f.name: f.read_bytes() for f in files}
blocks = {name: be(data[8:264], "big") for name,data in blobs.items()}
print(len(files), len(files[0].read_bytes()), files[0].read_bytes()[:8], n.bit_length(), e)
```

Вывод `32 392 b'SCRIVEN\x00' 2048 257` читается по порядку. У нас 32 грамоты, первая занимает 392 байта и начинается с сигнатуры `SCRIVEN` и 0 байта. У RSA модуль 𝑛 длиной 2048 бит и открытый показатель 𝑒 = 257. Значение 𝑒 определяет степень, в которую возводится числовое сообщение перед взятием остатка по 𝑛. Дальше проверим, совпадает ли структура ключей у разных грамот.

![Scriven · иллюстрация 1](assets/01.webp)

## Восстанавливаем короткую формулу перехода

`next_x` задает следующий ключ грамоты как остаток от деления на `M_CHAIN`. Обозначим этот модуль 𝑀, множитель `W_MUL` через 𝑤, слагаемое `W_ADD` через 𝑎. Запись 𝐴 ≡ 𝐵 (mod 𝑀) означает, что у 2 чисел одинаковый остаток при делении на 𝑀. Например, 17 ≡5 (mod 12). В Python тот же остаток вычисляет `%`.

Ищем малые целые числа 𝑢, 𝑣, 𝑏, для которых 𝑢𝑤 ≡ 𝑣 и 𝑢𝑎 ≡ 𝑏 (mod 𝑀). Для поиска строим решетку - множество целочисленных комбинаций строк матрицы. Строка (𝑣, 𝑏, 𝑢) принадлежит ей именно при этих двух сравнениях.

![Формула 1](assets/formula-01@2x.webp)

Любая комбинация строк имеет вид (𝑗𝑀 + 𝑢𝑤, 𝑘𝑀 + 𝑢𝑎, 𝑢) для целых 𝑗, 𝑘, 𝑢. Первые 2 координаты можно проверить остатками по 𝑀. Метод LLL ищет базис с короткими строками, то есть небольшими координатами. Проверяем первую полученную строку двумя сравнениями. Если 𝑢 отрицательное, меняем знак сразу у всех трех координат.

```python
M, w, a = pub.M_CHAIN, pub.W_MUL, pub.W_ADD
short = list(fmpz_mat([[M,0,0],[0,M,0],[w,a,1]]).lll().entries()
[:3])
v, b, u = [int(z) * (1 if short[2] > 0 else -1) for z in short]
assert (u*w-v) % M == (u*a-b) % M == 0
print(u, v, b)
```

Получаем `3 7 5`. Если 𝑥, 𝑦 - соседние ключи, то равенство остатков позволяет добавить целочисленный перенос 𝑞.

![Формула 2](assets/formula-02@2x.webp)

Оба ключа лежат в \[0, 𝑀). При 𝑢 = 3, 𝑣 = 7, 𝑏 = 5 величина 7𝑥 + 5 −3𝑦 строго больше −3𝑀 и строго меньше 7𝑀. Перенос 𝑞 целый, поэтому достаточно проверить значения от −2 до 6 включительно. В Python верхняя граница `range` исключается, поэтому пишем `range(-2,7)`.

## Ищем связь между RSA-блоками

`build_block` кладет ключ между постоянным префиксом и 16-байтовым суффиксом. Заменяем ключ нулями через `message(0, SUFFIX)` и получаем постоянную часть 𝑇. Любое сообщение этой формы равно 𝑚 = 𝑇 + 2¹²⁸𝑥. Для соседнего 𝑚′ подставляем найденную связь.

![Формула 3](assets/formula-03@2x.webp)

В публичном ключе один показатель 𝑒 = 257. Если 2 шифротекста действительно соседи, исходное сообщение 𝑚 является корнем сразу 2 полиномов.

![Формула 4](assets/formula-04@2x.webp)

Метод Франклина и Рейтера ищет общий корень таких двух полиномов. Если 𝑚 является корнем каждого, оба делятся на 𝑋 − 𝑚. Например, полиномы (𝑋 −4)(𝑋 + 1) и (𝑋 −4)(𝑋 + 3) имеют общий линейный множитель 𝑋 −4. Из этого множителя читается корень 4.

Ищем общий делитель методом Евклида. Пока остаток от деления ненулевой, заменяем пару «делимое, делитель» на «делитель, остаток». Работаем по составному модулю 𝑛, поэтому перед взятием остатка делаем старший коэффициент делителя равным единице умножением на обратный остаток. `pow(a,-1,n)` вычисляет число, которое при умножении на 𝑎 дает остаток 1 по 𝑛. Если обратного остатка нет, пропускаем эту проверку. Линейный делитель 𝑔₁𝑋 + 𝑔₀ дает корень −𝑔₀𝑔⁻¹₁ (mod 𝑛).

Первый фрагмент задает полиномиальное кольцо и вычисляет части, одинаковые для всех пар. При вычислении 𝐺 заранее заменяем старшую степень 𝑋²⁵⁷ на 𝑐, так как работаем по остатку от 𝐹. Это сохраняет общий делитель.

```text
R = fmpz_mod_poly_ctx(n)
X = R.gen()
T = pub.message(0,pub.SUFFIX)
inv_u = pow(u,-1,n)
alpha = v*inv_u % n
affine = {q:(alpha*X+((u-v)*T+(b-q*M)*(1<<128))*inv_u)**e for q in range(-2,7)}
top = pow(alpha,e,n)
lower = {q:f-top*X**e for q,f in affine.items()}
```

**Проверяем соседство для пары**: После линейного остатка проверяем RSA первого блока, формат 𝑇 + 2¹²⁸𝑥 и RSA второго блока. Для второго берем `next_x` из выданного кода, поэтому ошибочная догадка не становится ключом.

```python
def pair_key(c, d, q):
    f, g = X**e-c, lower[q]+top*c-d
    while g.degree() > 0:
        lead = int(g.leading_coefficient())
        try:
            g = g * pow(lead, -1, n)
        except ValueError:
            return None
        f, g = g, f % g
    if g or f.degree() != 1:
        return None
    root = -int(f[0])*pow(int(f[1]),-1,n) % n
    x = (root-T) >> 128
    if not 0 <= x < M or root != pub.message(x,pub.SUFFIX):
        return None
    y = pub.next_x(x,w,a)
    if pow(root,e,n) == c and pow(pub.message(y,pub.SUFFIX),e,n) == d:
        return x
```

Пары проверяем по порядку имен: Если известна одна соседняя пара, полный перебор ее компоненты не нужен. Идем вперед с `next_x` и назад с `prev_x`, а `open_sealed` распознает правильное имя по тегу. Функция из выдачи возвращает пару `(квитанция, доля)` или `None`. Объединяем имена в порядке обхода. После каждой найденной компоненты исключаем только ее имена, чтобы продолжить поиск.

```python
from itertools import permutations
def find_pair(names):
    for left,right in permutations(sorted(names),2):
        for q in range(-2,7):
            x = pair_key(blocks[left],blocks[right],q)
            if x is not None:
                return left,right,q,x

def walk(x, step):
    names, seen = [], set()
    while x not in seen:
        hits = [name for name,data in blobs.items() if pub.open_sealed(name,data,x) is not None]
        if len(hits) != 1:
            break
        names.append((hits[0],x))
        seen.add(x)
        x = step(x,w,a)
    return names

remaining = set(blobs)
chains = []
while sum(len(c) == pub.PHASE1_COUNT for c in chains) < 2:
    hit = find_pair(remaining)
    if hit is None:
        raise ValueError("no next component")
    left,right,q,x = hit
    back = walk(pub.prev_x(x,w,a),pub.prev_x)
    chain = back[::-1] + walk(x,pub.next_x)
    remaining.difference_update(name for name,_ in chain)
    chains.append(chain)
    print(left,right,q,len(chain))
```

В консоли видно следующее:

```text
abstract-1897.vellum mortgage.vellum -2 10
abstract-1898.vellum annex-7.vellum 5 3
codicil-b.vellum easement-9.vellum 3 10
```

Компонентой здесь называется набор грамот, связанных переходом в обоих направлениях. `PHASE1_COUNT` в программе равен 10. Короткая цепочка из 3 грамот дает слишком мало квитанций, а 2 цепочки из 10 подходят для дальнейшей проверки.

Проверим кандидатов с конца списка: такой порядок будет нужен только для воспроизведения примера. Рабочая гипотеза о первой проверяемой цепочке подтвердится позже, когда ее данные откроют именно `counterseal.bin` с номером `4419`. Если тег не совпадет, меняем `choice` на `0` и повторяем вычисления с блока выбора цепочки.

```python
long_chains = [c for c in chains if len(c) == pub.PHASE1_COUNT]
choice = -1
chain = long_chains[choice]
opened = [pub.open_sealed(name,blobs[name],x) for name,x in chain]
receipts = [pub.unpack_phase1_receipt(receipt) for receipt,_ in opened]
payloads = [payload for _,payload in opened]
print([name for name,_ in chain])
```

## Убираем шум из квитанций

В каждой квитанции `unpack_phase1_receipt` читает 32 байта замаскированного состояния, три 4-байтовых числа 𝑏ᵢ и 8 байт исходных данных `seed`. По одинаковому `seed` и номеру `slot` от 0 до 2 функция `rlwe_row` каждый раз выдает одну и ту же строку из 16 чисел. Секретные коэффициенты в самой строке не хранятся.

Эти строки описывают постоянный член произведения полиномов при правиле 𝑌 ¹⁶ = −1. Например, произведение 𝑎₁₅𝑌 ¹⁵ и 𝑠₁𝑌 дает −𝑎₁₅𝑠₁, а 𝑎₀𝑠₀ остается с плюсом. Поэтому строка имеет порядок \[𝑎₀, −𝑎₁₅, …, −𝑎₁\]. Скалярное произведение строки с 𝑠 означает попарное умножение 16 чисел и сложение результатов.

В десяти квитанциях всего 30 уравнений 𝑏ᵢ = 𝐴ᵢ𝑠 + 𝑒ᵢ (mod 𝑞). Здесь 𝑠 - скрытые 16 коэффициентов, 𝑞 = 2³² −5, а ошибка 𝑒ᵢ лежит от −3 до 3. Если прямо решить первые 16 уравнений, то ошибки попадут в ответ. Вместо этого сначала восстанавливаем сами ошибки.

Разделяем матрицу на первые 16 строк 𝐴₀ и оставшиеся 14 строк 𝐴₁. Аналогично делим 𝑏 и 𝑒. Квадратная матрица 𝐴₀ здесь обратима. Умножение на ее обратную матрицу возвращает исходный вектор, как деление возвращает исходное число после умножения. Поэтому первое уравнение дает 𝑠 = 𝐴⁻¹₀ (𝑏₀ − 𝑒₀). Подставляем это во второе. При 𝐻 = 𝐴₁𝐴⁻¹₀ и 𝑧 = 𝑏₁ − 𝐻𝑏₀ скрытые коэффициенты сокращаются.

![Формула 5](assets/formula-05@2x.webp)

```text
samples = [(pub.rlwe_row(seed,j), values[j]) for _,values,seed in receipts for j in range(3)]
qL = pub.Q_LWE
Fq = fmpz_mod_ctx(qL)
A0 = fmpz_mod_mat([row for row,_ in samples[:16]],Fq)
A1 = fmpz_mod_mat([row for row,_ in samples[16:]],Fq)
b0 = fmpz_mod_mat([[y] for _,y in samples[:16]],Fq)
b1 = fmpz_mod_mat([[y] for _,y in samples[16:]],Fq)
IA = A0.inv()
H = A1*IA
z = b1-H*b0
```

Числа 𝑒ᵢ малы и в обычном смысле, и как координаты вектора. Строим решетку с 31 координатой. Первые 16 отвечают 𝑒₀, следующие 14 - 𝑒₁, последняя отличает сдвиг 𝑧 от произвольной комбинации строк. Строки из 𝑞𝐼 позволяют выбирать любые целые представители остатков. Последняя строка добавляет 𝑧.

![Формула 6](assets/formula-06@2x.webp)

Ищем в выводе LLL строку с последней координатой ±1 и абсолютной величиной остальных координат не больше трех - у нас это кандидат на вектор ошибок. Если последняя координата отрицательная, то меняем знак всех координат. Затем вычисляем 𝑠 = 𝐴⁻¹₀ (𝑏₀ − 𝑒₀) и заменяем большие остатки близкими к нулю отрицательными числами. Например, остаток 𝑞 −3 читается как −3. Проверяем все 30 уравнений.

```python
B = [[int(i==j) for j in range(16)]+[int(H[t,i]) for t in range(14)]+[0] for i in range(16)]
B += [[0]*16+[qL*int(i==j) for j in range(14)]+[0] for i in range(14)]
B += [[0]*16+[int(z[i,0]) for i in range(14)]+[1]]
reduced = fmpz_mat(B).lll()
rows = [[int(reduced[i,j]) for j in range(31)] for i in range(31)]
short_error = next(row for row in rows if abs(row[-1]) == 1 and max(map(abs,row[:-1])) <= 3)
errors = [short_error[-1]*c for c in short_error[:-1]]
s_col = IA*(b0-fmpz_mod_mat([[c] for c in errors[:16]],Fq))
s = [(int(s_col[i,0])+qL//2)%qL-qL//2 for i in range(16)]
assert max(map(abs,s)) <= pub.SECRET_BOUND
assert [(y-pub.rlwe_dot(row,s)+qL//2)%qL-qL//2 for row,y in samples] == errors
ks = [(masked-pub.rlwe_mask(s,i)) % pub.MOD_X for i,(masked,_,_) in enumerate(receipts)]
print(s)
print(len(ks), hex(ks[0]))
```

В консоли появляются следующие значения:

```text
[270, 520, -690, 988, 403, 70, 978, -639, 764, -216, -213, -491, -856, 11, 387, 1018]
10 0xba096877f7376d93e4a3811d25bde61af58958d762b4a9256224b2b92f4f9e2d
```

`rlwe_mask` хеширует 16 знаковых 2-байтовых коэффициентов вместе с индексом. Вычитаем маску по модулю 2²⁵⁶. Индекс берем из порядка цепочки, начиная с нуля.

## Предсказываем следующие состояния

В `step_drift_schedule` видна рекуррента - правило, которое вычисляет следующее число из нескольких предыдущих. Обозначим через 𝑊 = 2²⁵⁶ модуль состояния, через![𝑝_(d) = 2⁴⁰ −87](assets/inline-01@2x.webp) модуль дрейфа, через![𝐵_(c)](assets/inline-02@2x.webp) слагаемое, кратное![𝑝_(d)](assets/inline-03@2x.webp). Шум 𝑟ₜ находится между нулем и![𝑝_(d) −1](assets/inline-04@2x.webp).

![Формула 7](assets/formula-07@2x.webp)

Из 10 состояний получаем 7 уравнений. Вычитаем уравнение при 𝑡 = 0 из остальных. Общее слагаемое![𝐵_(c)](assets/inline-05@2x.webp) исчезает. Пусть 𝑑ⱼ,ₜ = 𝑘ₜ₊₃₋ⱼ − 𝑘₃₋ⱼ для 𝑗 = 1, 2, 3 и 𝑦ₜ = 𝑘ₜ₊₃ − 𝑘₃, где 𝑡 = 1, …, 6. Остается

![Формула 8](assets/formula-08@2x.webp)

Разности 𝑟ₜ − 𝑟₀ малы по сравнению с 𝑊, поэтому ищем их вместе с 𝑎ⱼ еще одним сокращением решетки. Умножаем первые 6 координат на 𝑆 = 𝑊/2⁴⁰, чтобы ошибка размера около 2⁴⁰ давала координату размера около 𝑊. Первые 6 строк с 𝑊𝑆 на диагонали разрешают менять остатки на кратное модулю. Еще 3 строки содержат −𝑆𝑑ⱼ,ₜ и единицу на месте 𝑎ⱼ. Последняя строка добавляет 𝑆𝑦ₜ и маркер 𝑊.

У нужного вектора последняя координата равна 𝑊 с точностью до общего знака. Первые 6 координат после деления на 𝑆 дают разности шумов. Следующие 3 дают коэффициенты 𝑎₁, 𝑎₂, 𝑎₃. По исходному уравнению при 𝑡 = 0 вычисляем![𝐵_(c) + 𝑟₀](assets/inline-06@2x.webp). Из ограничения на `b_coarse` в `step_drift_schedule` следует![0 ≤ 𝐵_(c) + 𝑟₀ < 𝑊](assets/inline-07@2x.webp), поэтому остаток по 𝑊 сохраняет это число. Так как![𝐵_(c)](assets/inline-08@2x.webp) кратно![𝑝_(d)](assets/inline-09@2x.webp), остаток уже по![𝑝_(d)](assets/inline-10@2x.webp) дает 𝑟₀. Прибавляем 6 найденных разностей и проверяем все 7 исходных уравнений.

```python
W, pd = pub.MOD_X, pub.P_DRIFT
S = W//(1<<40)
dx = [[(ks[t+2-j]-ks[2-j]) % W for t in range(1,7)] for j in range(3)]
dy = [(ks[t+3]-ks[3]) % W for t in range(1,7)]
B = [[W*S*int(i==j) for j in range(10)] for i in range(6)]
B += [[(-x)%W*S for x in dx[j]]+[int(j==h) for h in range(3)]+[0] for j in range(3)]
B += [[y*S for y in dy]+[0,0,0,W]]
red = fmpz_mat(B).lll()
candidates = [[int(red[i,j]) for j in range(10)] for i in range(10) if abs(red[i,9]) == W]
candidate = next(row for row in candidates if max(abs(c) for c in row[:6]) < pd*S)
sgn = 1 if candidate[-1] > 0 else -1
aa = [sgn*x % W for x in candidate[6:9]]
base = (ks[3]-sum(aa[j]*ks[2-j] for j in range(3)))%W
r0 = base % pd
Bc = base-r0
rs = [r0]+[r0+sgn*x//S for x in candidate[:6]]
assert all(0 <= x < pd for x in rs)
assert all((sum(aa[j]*ks[t+2-j] for j in range(3))+Bc+rs[t])%W == ks[t+3] for t in range(7))
print(rs)
```

В консоли:

```text
[116863251186, 142210128809, 167557006432, 192903884055, 257065463758, 1080667658369, 465473709521]
```

Первые 4 значения выглядят как арифметическая прогрессия, но пятое ломает это предположение. Для продолжения используем вторую формулу из `step_drift_schedule`, которая задает сам шум.

![Формула 9](assets/formula-09@2x.webp)

7 уже полученных шумов дают 4 уравнения. Первое использует 𝑟₀, 𝑟₁, 𝑟₂, чтобы получить 𝑟₃. Последнее использует 𝑟₃, 𝑟₄, 𝑟₅, чтобы получить 𝑟₆.

Операция `rref()` выполняет исключение Гаусса над остатками. В таблице слева записываем коэффициенты при неизвестных, справа - результат уравнения. Допустимые преобразования строк приводят левую часть к единичной матрице с возможными нулевыми строками ниже. Тогда справа читаются значения неизвестных. Ранг равен числу независимых условий. Для 4 неизвестных здесь нужен ранг 4, а подстановка должна подтвердить все исходные уравнения. Функцию `field_solution` переиспользуем для этой операции в других полях.

```python
def field_solution(coefficients, right, modulus):
    width = len(coefficients[0])
    matrix = fmpz_mod_mat([row+[y] for row,y in zip(coefficients,right)],fmpz_mod_ctx(modulus))
    reduced,rank = matrix.rref()
    if rank != width or any(int(reduced[i,i]) != 1 for i in range(width)):
        raise ValueError("matrix does not have a unique solution")
    answer = [int(reduced[i,width]) for i in range(width)]
    if any((sum(a*b for a,b in zip(row,answer))-y)%modulus for row,y in zip(coefficients,right)):
        raise ValueError("inconsistent system")
    return answer,rank

cc,rank = field_solution([[rs[t+2],rs[t+1],rs[t],1] for t in range(4)],rs[3:7],pd)
prediction = pub.step_drift_schedule(ks[:3],aa,Bc//pd,rs[:3],cc,14)
assert prediction[:10] == ks
print(rank, hex(prediction[10]>>16))
```

В консоли появляются следующие значения:

```text
4 0xfe89f6f28f2bbabf8aae787b3be220d531bf2104850fb7376652eafbf4cb
```

`4` - ранг системы. Число после него - старшие 240 бит прогноза 𝑘₁₀. Список `prediction` начинается с тех же 10 состояний, которые извлекли из квитанций. 4 новых состояния используем для поиска последних грамот.

## Привязываем хвостовые грамоты и подбираем PIN

`seal_phase2` заменяет младшие 16 бит ключа при записи. Эти биты не нужно подставлять обратно в рекурренту. В `chameleon_x` от ключа используются только старшие биты. Функция шифрует nonce и 20 нулевых байтов в AES-ECB, сводит число по модулю 𝑀 и получает поле для `message`. Поэтому сначала можно найти нужную грамоту по ее RSA-блоку и только потом перебирать PIN.

Сопоставляем каждый из 4 прогнозов с грамотой. На каждом шаге должно быть ровно одно точное совпадение RSA-блока. Затем открываем выбранную грамоту с каждым младшим значением от `0` до `65535`. Первый успешный GCM-тег подтверждает ключ для этой грамоты.

```python
tail = []
for state in prediction[10:]:
    hi = state & ~65535
    matches = [name for name,data in blobs.items()
               if pow(pub.message(pub.chameleon_x(hi,data[264:276]),pub.SUFFIX),e,n) == blocks[name]]
    assert len(matches) == 1
    tail.append((matches[0],hi))

for name,hi in tail:
    for pin in range(1<<16):
        result = pub.open_sealed(name,blobs[name],hi|pin)
        if result is not None:
            payloads.append(result[1])
            print(name, f"{pin:04x}")
            break
    else:
        raise ValueError("no authenticated PIN")

assert len(payloads) == 14
```

Консоль:

```text
warranty.vellum 4a10
ratification.vellum 0f0f
transfer.vellum fee4
survey-2.vellum fead
```

## Исправляем две доли и открываем контрпечать

Каждая из 14 долей содержит 4 байта координаты 𝑥ᵢ, 32 байта значения 𝑦ᵢ и 12 байт соли. Соль - дополнительные байты, которые сохраняем для вычисления хеша. В `polynomial_value` видно, что значения считают по модулю 𝑝ₛ = 2²⁵⁵ −19. `SHARE_THRESHOLD=10` означает, что секретный полином 𝑓 имеет степень меньше 10. Для такого полинома достаточно 10 верных точек. Его значение в нуле равно свободному коэффициенту, который нужен для ключа контрпечати.

В `SHARE_ERRORS` указан запас на 2 ошибочные точки. Тег GCM подтверждает целостность записи, но я мог зашифровать неверное 𝑦ᵢ правильным ключом. Чтобы узнать позиции таких записей, применяем метод Берлекэмпа - Уэлча. Ищем многочлен 𝐸 степени два со старшим коэффициентом 1. Его корни должны соответствовать испорченным точкам. Второй многочлен 𝑄 = 𝑓𝐸 имеет степень меньше 12.

![Формула 10](assets/formula-10@2x.webp)

На верной точке 𝑄(𝑥ᵢ) = 𝑦ᵢ𝐸(𝑥ᵢ). На испорченной точке 𝐸(𝑥ᵢ) = 0, и обе стороны этого равенства тоже равны нулю. Это и позволяет построить систему до того, как мы узнали позиции ошибок.

Получаем 14 линейных уравнений на 14 неизвестных. В каждой строке сначала идут 12 степеней 𝑥ᵢ для коэффициентов 𝑄, затем −𝑦ᵢ и −𝑦ᵢ𝑥ᵢ для 𝑒₀ и 𝑒₁. Правая часть равна 𝑦ᵢ𝑥²ᵢ. Числа читаем функцией `decode_share`, систему решаем через `field_solution`. `divmod(Q,E)` возвращает частное и остаток. Нужны нулевой остаток и степень частного меньше десяти.

```python
ps = pub.SHARE_PRIME
shares = [pub.decode_share(data) for data in payloads]
share_rows = [[pow(x,j,ps) for j in range(12)]+[-y,-y*x] for x,y in shares]
share_right = [y*pow(x,2,ps)%ps for x,y in shares]
coeff,share_rank = field_solution(share_rows,share_right,ps)
Ps = fmpz_mod_poly_ctx(ps)
f,rem = divmod(Ps(coeff[:12]),Ps(coeff[12:]+[1]))
assert not rem and f.degree() < 10
bad_shares = [i for i,(x,y) in enumerate(shares) if int(f(x)) != y]assert bad_shares == [i for i,(x,_) in enumerate(shares) if not Ps(coeff[12:]+[1])(x)]
assert len(bad_shares) == 2
constant = int(f(0))
endorsement = pub.endorsement_digest(payloads)
print(share_rank, bad_shares, hex(constant))
print(endorsement.hex())
```

В консоли:

```text
14 [1, 4] 0x691e108dd996010ee07c642a09d57b248f33e73a7909ef4337c26055837a84da
4e421996986d16f98e517aa3a1ff60d1bc4d64d7562464c9dd6a1aa7055a1f1f
```

Первая строка содержит ранг `14`, индексы ошибок `[1, 4]` и свободный коэффициент 𝑓(0) в hex. Индексация начинается с нуля, поэтому ошибки находятся во 2 и 5 долях. Вторая строка содержит `endorsement` - SHA-256 от домена `SCRIVEN-ENDORSE::` и всех исходных долей целиком. Для этого хеша сохраняем ошибки, соли и порядок обхода. Если сначала исправить значения или отсортировать доли, тег контрпечати перестанет совпадать.

Открываем `counterseal.bin`. Как видно в `open_counterseal`, первые 8 байт задают сигнатуру, следующие 4 содержат номер сделки, а следующие 12 - `nonce`. Здесь тег проверяется с учетом всего 24-байтового заголовка. В `settlement_key` идентификатор из заголовка записывается четырьмя байтами, а 𝑓(0) - 32 байтами. Из них и `endorsement` получается ключ:

![Формула 11](assets/formula-11@2x.webp)

Здесь BEₖ записывает число в 𝑘 байтах в порядке big-endian, а ∥ означает соединение байтов слева направо. Публичная функция `open_counterseal` рассчитывает этот ключ и проверяет тег. При успехе она возвращает номер сделки, две точки, соль и контрольный хеш. Если видим `None`, возвращаемся к блоку `choice`, меняем значение на `0` и заново проходим шаги от разбора квитанций.

```python
opened_counterseal = pub.open_counterseal(Path("counterseal.bin").read_bytes(),constant,endorsement)
assert opened_counterseal is not None, "choose the other chain"
deal,descriptor = opened_counterseal
assert deal == 4419
P,Q,salt,goal = descriptor
print(deal, [len(x) for x in (salt,goal)])
```

Вывод `4419 [16, 32]` подтверждает выбранную ветку и размеры соли и цели.

## Восстанавливаем скаляр по разрядам

`ring_point_valid` проверяет уравнение кривой Эдвардса над остатками по модулю 𝑝⁸.

![Формула 12](assets/formula-12@2x.webp)

Точки 𝑃 и 𝑄 связаны равенством 𝑄 = \[𝑠\]𝑃, где квадратные скобки означают повторное сложение точки. Здесь 𝑠 - одно целое число, которое в консоли назовем `scalar`. Нейтральный элемент 𝑂 = (0, 1) играет роль нуля. При сведении по модулю 𝑝 обе точки дают 𝑂. Но над 𝑝⁸ в них остаются ненулевые разряды выше первого, поэтому вывод каталога о нулевом скаляре не подтверждается.

Идея опирается на раздел 3 работы Салы и Тауфера. Ядром редукции называют точки, которые превращаются в 𝑂 после взятия остатков координат по 𝑝. Статья работает с формой Вейерштрасса, а в этой задаче та же идея применяется к кривой в форме Эдвардса. [Статья о кривых над конечными кольцами](https://arxiv.org/abs/2010.15543).

`ring_add` выполняет сложение. Для 𝑥-координаты результата используем правило из `_ring_add_kernel`:

![Формула 13](assets/formula-13@2x.webp)

Если 𝑥₁, 𝑥₂ кратны 𝑝, то знаменатель дает остаток 1 по 𝑝 и имеет обратное значение по 𝑝⁸. Если обе 𝑥-координаты кратны 𝑝k, а обе 𝑦-координаты дают остаток 1 по 𝑝, то по модулю 𝑝k⁺¹ дробь упрощается до 𝑥₁ + 𝑥₂. Так можно работать с одним разрядом скаляра за раз.

Для 𝑃ᵢ = \[𝑝ⁱ\]𝑃 координата 𝑥(𝑃ᵢ) делится на 𝑝ⁱ⁺¹, а после деления остается ненулевой остаток по модулю 𝑝. Пусть 𝑅ᵢ - точка 𝑄 за вычетом уже найденных разрядов. Тогда следующий разряд 𝑑ᵢ вычисляется из отношения ведущих коэффициентов по модулю 𝑝.

![Формула 14](assets/formula-14@2x.webp)

Деление координат на 𝑝ⁱ⁺¹ целочисленное и точное. Обращаем лишь ненулевой коэффициент в поле по модулю 𝑝. Например, если в учебном случае 𝑝 = 7, а остатки после деления равны 3 у 𝑅ᵢ и 2 у 𝑃ᵢ, то разряд равен 3 ⋅2⁻¹ = 3 ⋅4 ≡5 (mod 7). Вычитаем `[5]P_i` и тем самым обнуляем этот разряд в остаточной точке. В реальной выдаче проделываем то же для 7 разрядов, опираясь на `ring_mul` и `ring_add`.

```python
p = pub.RING_P
residual,Pi = Q,P
digits = []
print(tuple(v%p for v in P), tuple(v%p for v in Q))
for i in range(7):
    scale = p**(i+1)
    assert Pi[0]%scale == residual[0]%scale == 0
    di = (residual[0]//scale)*pow((Pi[0]//scale)%p,-1,p)%p
    digits.append(di)
    residual = pub.ring_add(residual,pub.ring_mul(-di,Pi))
    Pi = pub.ring_mul(p,Pi)

scalar = sum(di*p**i for i,di in enumerate(digits))
assert Pi == residual == (0,1)
assert pub.ring_mul(scalar,P) == Q
print(len(digits), digits[0], scalar.bit_length(), residual)
```

Результат консоли:

```text
(0, 1) (0, 1)
7 720433775384851146 425 (0, 1)
```

## Находим 18-битный номер регистрации

Контрольный хеш позволяет проверить номер без открытия регистра на каждой попытке. SHA-256 превращает переданные байты в 32-байтовое значение для сравнения. В `counterseal_work_digest` виден порядок полей: доменная строка `SCRIVEN-WORK::`, скаляр в 54 байтах, соль и номер в 3 байтах big-endian. Номер ограничен 18 битами. Поэтому проверяем максимум 2¹⁸ = 262144 значений. Останавливаемся, как только вычисленный хеш совпадет с `goal`.

```python
for number in range(1<<pub.COUNTERSEAL_WORK_BITS):
    if pub.counterseal_work_digest(scalar,salt,number) == goal:
        break
else:
    raise ValueError("work hash not matched")

print(number, number+1)
_,(register_rows,register_salt) = pub.open_register(Path("register.bin").read_bytes(),constant,endorsement,scalar,number)
print(len(register_rows),len(register_rows[0][1]))
```

Консоль:

```text
178293 178294
32 4
```

Первое число - найденный номер, второе - количество проверенных вариантов, включая ноль. В `register_wrap_key` скаляр и номер добавляются к![𝐾_(deal)](assets/inline-11@2x.webp):

![Формула 15](assets/formula-15@2x.webp)

`open_register` использует этот ключ для проверки и чтения `register.bin`.

Строка `32 4` означает 32 строки с 4 значениями в каждой. У каждой строки своя общая координата 𝑥ᵢ, а в конце контейнера хранится соль для ключа регистра.

## Восстанавливаем 4 полосы регистра

Ко всем 4 полиномам применяются одни и те же 32 координаты 𝑥ᵢ. Степень каждого полинома меньше `REGISTER_DIMENSION = 16`. Параметр `REGISTER_ERRORS = 12` задает размер набора ошибочных строк. Как и у долей, тег GCM подтверждает сохранность записи, включая записанные ошибки. Раздельное декодирование имеет гарантированный радиус только ⌊(32 −16)/2⌋ = 8. Подсказка каталога про 4 независимых восстановления поэтому не дает нужной гарантии.

У ошибок 4 столбцов общие позиции. Повторяем идею с локатором, но теперь один монический 𝐸 степени 12 связывает все четыре числителя 𝑄ⱼ = 𝑓ⱼ𝐸. Это совместное декодирование чередующихся кодов Рида - Соломона, реализованное как одна линейная система. [Статья Yu и Loeliger о совместном декодировании](https://arxiv.org/abs/1612.07854).

![Формула 16](assets/formula-16@2x.webp)

У каждого 𝑄ⱼ 28 коэффициентов. Итого 4 ⋅28 + 12 = 124 неизвестных и 4 ⋅32 = 128 уравнений. Например, для 𝑗 = 1 степени 𝑥ᵢ кладем в столбцы с индексами от 28 до 55. Три блока для остальных 𝑄ⱼ в этой строке остаются нулевыми. В последние 12 столбцов записываем −𝑦ᵢ,ⱼ𝑥ᵃᵢ для 𝑎 от 0 до 11. Все операции идут по модулю 𝑝 = 2⁶¹ −1.

Счет уравнений показывает, что данных может хватить. Полный ранг 124 устанавливаем только после сокращения матрицы. Отдельно проверяем деление 𝑄ⱼ/𝐸 и сравниваем вычисленные значения с каждой из 32 строк. Это важно, потому что решение линейной системы еще нужно связать с исходными полиномами и ошибками.

```python
pr = pub.REGISTER_PRIME
width,degree,lanes = 28,12,4
matrix,right = [],[]
for x,values in register_rows:
    powers = [pow(x,i,pr) for i in range(width)]
    for j,y in enumerate(values):
        row = [0]*124
        row[j*width:(j+1)*width] = powers
        row[112:] = [-y*z for z in powers[:degree]]
        matrix.append(row)
        right.append(y*powers[degree])

sol,rank = field_solution(matrix,right,pr)
Pr = fmpz_mod_poly_ctx(pr)
locator = Pr(sol[112:]+[1])
polys = []
for j in range(lanes):
    f,rem = divmod(Pr(sol[j*width:(j+1)*width]),locator)
    assert not rem and f.degree() < 16
    polys.append(f)

bad_rows = [i for i,(x,ys) in enumerate(register_rows) if [int(f(x)) for f in polys] != ys]
assert bad_rows == [i for i,(x,_) in enumerate(register_rows) if not locator(x)]
assert len(bad_rows) == degree
constants = [int(f(0)) for f in polys]
print(len(matrix),rank)
print(bad_rows)
print(constants)
```

В консоли появляются следующие значения:

```text
128 124
[0, 6, 11, 12, 14, 16, 17, 18, 20, 24, 27, 28]
[1336855813252056036, 1980582061524124190, 419264391246594382, 303440065035207761]
```

Так мы проверяем все 128 значений. Номера строк начинаются с 0. Ошибочные строки совпадают с корнями 𝐸 среди координат регистра. Четыре числа в последней строке - значения 𝑓ⱼ(0) в порядке столбцов. Функция `register_secret` записывает каждое по 8 байт, добавляет соль регистра и вычисляет ключ:

![Формула 17](assets/formula-17@2x.webp)

## Читаем флаг из итоговой записи

Флаг хранится в зашифрованной части `settlement.bin`. До этого шага у нас есть все данные для ключа. `constants` и `register_salt` получили из регистра, `constant` и `endorsement` - из долей грамот, `scalar` и `number` - из контрпечати. По ним `register_secret` и `final_settlement_key` вычисляют ключ![𝐾_(final)](assets/inline-12@2x.webp).

![Формула 18](assets/formula-18@2x.webp)

Открываем `scriven.py` и смотрим в `def seal_settlement`. Перед шифрованием программа записывает в `body` 2 байта длины текста, сам текст и 0 до общего размера 256 байт. В итоговом файле перед шифротекстом записан открытый заголовок длиной 24 байта, а после шифротекста идут 16 байт тега GCM. `open_settlement` читает именно эти поля. Повторим ее действия по отдельности, чтобы увидеть промежуточный `body`.

Кодом ниже **в той же консоли Python**, в которой только что получили четыре значения `constants`, прочитаем флаг.

```python
import re
from Crypto.Cipher import AES

blob = Path("settlement.bin").read_bytes()
assert len(blob) == 296 and blob[:8] == b"SETTLE\0\0"
number_of_deal = int.from_bytes(blob[8:12],"big")
assert number_of_deal == 4419

register_key = pub.register_secret(constants,register_salt)
final_key = pub.final_settlement_key(constant,number_of_deal,endorsement,scalar,number,register_key)
cipher = AES.new(final_key,AES.MODE_GCM,nonce=blob[12:24])
cipher = cipher.update(blob[:24])
body = cipher.decrypt_and_verify(blob[24:-16],blob[-16:])
print("File:", "settlement.bin", len(blob), "bytes")
print("Deal:", number_of_deal)
print("GCM tag verified; decrypted body:", len(body), "bytes")

size = int.from_bytes(body[:2],"big")
assert 0 < size <= 254 and not any(body[2+size:])
plain = body[2:2+size]
assert re.fullmatch(rb"DataCity\{[A-Za-z0-9_]+\}",plain)
print("Length field:", body[:2].hex(), "=", size)
print("Text bytes (hex):")
for offset in range(0,len(plain),16):
    print(plain[offset:offset+16].hex(" "))


digest = sha256(b"DEAL-4419::"+plain).hexdigest()
print("SHA-256 calculated:")
print(digest)
print("SHA-256 in scriven.py:")
print(pub.DEAL_4419_COMMIT)
assert digest == pub.DEAL_4419_COMMIT
print("Flag (ASCII):")
print(plain.decode("ascii"))
```

При выполнении получаем такой вывод:

```text
File: settlement.bin 296 bytes
Deal: 4419
GCM tag verified; decrypted body: 256 bytes
Length field: 0035 = 53
Text bytes (hex):
44 61 74 61 43 69 74 79 7b 68 30 57 5f 6d 34 63
48 5f 64 31 64 5f 31 74 5f 63 30 53 74 5f 54 30
5f 53 30 31 76 33 5f 74 68 31 73 5f 62 72 34 31
6e 72 30 74 7d
SHA-256 calculated:
8cc2bb2a1d4e4b41d8e9f333ddf6dd24f9ce91e8d3aedf038694a1a1a9c685bd
SHA-256 in scriven.py:
8cc2bb2a1d4e4b41d8e9f333ddf6dd24f9ce91e8d3aedf038694a1a1a9c685bd
Flag (ASCII):
DataCity{h0W_m4cH_d1d_1t_c0St_T0_S01v3_th1s_br41nr0t}
```

`decrypt_and_verify` возвращает `body` только при совпадении тега. Затем `body[:2]` дает длину, а `body[2:2+size]` выбирает ровно столько байт из расшифрованного тела. Например, первые байты `44 61 74 61 43 69 74 79 7b` в ASCII читаются как `DataCity{`, а последний `7d` соответствует закрывающей скобке `}`. `plain.decode("ascii")` читает таким же образом всю последовательность, включая регистр букв и подчеркивания.

Две строки SHA-256 совпадают. Первая вычислена по `b"DEAL-4419::" + plain`, вторая взята из `DEAL_4419_COMMIT` в выданном `scriven.py`. Тег подтверждает успешную расшифровку файла найденным ключом. Совпадение хеша отдельно подтверждает, что извлеченные байты относятся к целевому результату сделки `4419`.

```text
DataCity{h0W_m4cH_d1d_1t_c0St_T0_S01v3_th1s_br41nr0t}
```
