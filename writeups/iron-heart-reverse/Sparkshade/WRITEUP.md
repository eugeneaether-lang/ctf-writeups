# Sparkshade

`#reverse` `#windows`

**Флаг:** `DataCity{sp4rksh4d3_0dd_w1nd1ng5_5t1ll_l1v3}`

## Решение

Запустим, наверное:)

![Sparkshade · иллюстрация 1](assets/01.webp)

Нам нужно подобрать правильную строку, которая выведет ignition. Этой строкой и будет флаг. Проведем первичный анализ `sparkshade.exe`:

![Sparkshade · иллюстрация 2](assets/02.webp)

Наш PE экземпляр написан на C++, дальше его спокойно и без лишних плагинов (как, например, понадобилось бы для Rust) можно изучить в IDA/Ghidra. Секция ресурсов ничего важного не содержит:

![Sparkshade · иллюстрация 3](assets/03.webp)

Изучим секции (CFF Explorer):

![Sparkshade · иллюстрация 4](assets/04.webp)

Необычной секцией является `.spark`.

![Sparkshade · иллюстрация 5](assets/05.webp)

В секции `.spark` лежат четыре зашифрованные записи `SPRK`, одна за другой. Рассмотрим строки бинаря:

![Sparkshade · иллюстрация 6](assets/06.webp)

Больше всего интересуют эти строки - они явно вляют на результат вывода в консоли:

![Sparkshade · иллюстрация 7](assets/07.webp)

Посмотрим ссылки на них:

![Sparkshade · иллюстрация 8](assets/08.webp)

Перейдем в эту функцию. Функция имеет следующий вид:

```c
__int64 __fastcall sub_140001780(int a1, __int64 a2)
{
  unsigned int v4; // ebx
  int v5; // r15d
  SIZE_T v6; // rbx
  FILE *v7; // rax
  FILE *v9; // rax
  char *v10; // r12
  unsigned int v11; // r13d
  SIZE_T v12; // rbx
  _BYTE *v13; // rbp
  SIZE_T i; // rdi
  int v15; // edx
  HANDLE CurrentProcess; // rax
  FILE *v17; // rax
  const char *v18; // rcx
  __int64 v19; // [rsp+20h] [rbp-68h]
  int v20; // [rsp+2Ch] [rbp-5Ch]
  DWORD flOldProtect[3]; // [rsp+3Ch] [rbp-4Ch] BYREF
  __int64 v22; // [rsp+98h] [rbp+10h]

  sub_140001CA7();
  if ( a1 != 2 )
  {
    v7 = __acrt_iob_func(Ix: 2u);
    fwrite(Buffer: "usage: sparkshade.exe <spark>\n", ElementSize: 1u, ElementCount: 0x1Eu, Stream: v7);
    return 1;
  }
  v4 = strcmp(Str1: *(const char **)(a2 + 8), Str2: "--help");
  if ( v4 == 0 )
  {
    puts(Buffer: "SPARKSHADE / Iron Heart test bench");
    puts(Buffer: "usage: sparkshade.exe <spark>");
    puts(Buffer: "Find the original spark. A patched ignition is not a flag.");
    return v4;
  }
  if ( IsDebuggerPresent() )
  {
    v9 = __acrt_iob_func(Ix: 2u);
    fwrite(
      Buffer: "debugger attached: detach or bypass IsDebuggerPresent\n",
      ElementSize: 1u,
      ElementCount: 0x36u,
      Stream: v9);
    return 3;
  }
  if ( strlen(Str: *(const char **)(a2 + 8)) != 44 )
  {
    puts(Buffer: "misfire");
    return 1;
  }
  v20 = 0;
  v5 = 3;
  v6 = 0;
  v22 = a2;
  while ( 1 )
  {
    v10 = (char *)&unk_140006000 + v6;
    if ( *(_DWORD *)((char *)&unk_140006000 + v6) != 1263685715 )
      goto LABEL_31;
    if ( v10[4] != 1 )
      goto LABEL_31;
    if ( (unsigned __int8)v10[5] != v5 )
      goto LABEL_31;
    if ( v10[6] != 0 )
      goto LABEL_31;
    if ( v10[7] != 0 )
      goto LABEL_31;
    if ( (((unsigned __int8)v10[15] << 24)
        | (unsigned __int8)v10[12]
        | ((unsigned __int8)v10[14] << 16)
        | ((unsigned __int8)v10[13] << 8)) != 0 )
      goto LABEL_31;
    v11 = ((unsigned __int8)v10[11] << 24)
        | (unsigned __int8)v10[8]
        | ((unsigned __int8)v10[10] << 16)
        | ((unsigned __int8)v10[9] << 8);
    if ( v11 == 0 )
      goto LABEL_31;
    v12 = v6 + 16;
    if ( 512 - v12 < v11 )
      goto LABEL_31;
    v19 = *(_QWORD *)(v22 + 8);
    v13 = VirtualAlloc(lpAddress: nullptr, dwSize: v11, flAllocationType: 0x3000u, flProtect: 4u);
    if ( v13 == nullptr )
      goto LABEL_31;
    for ( i = 0; i != v11; ++i )
    {
      v15 = 61 * v5 - 91 + (i >> 4) + (i >> 1);
      if ( (i & 1) != 0 )
        LOBYTE(v15) = 0;
      v13[i] = v10[i + 16] ^ v15;
    }
    if ( !VirtualProtect(lpAddress: v13, dwSize: i, flNewProtect: 0x20u, lpflOldProtect: flOldProtect)
      || (CurrentProcess = GetCurrentProcess(),
          !FlushInstructionCache(hProcess: CurrentProcess, lpBaseAddress: v13, dwSize: i)) )
    {
      VirtualFree(lpAddress: v13, dwSize: 0, dwFreeType: 0x8000u);
LABEL_31:
      v17 = __acrt_iob_func(Ix: 2u);
      fwrite(Buffer: "bench error: cannot load a coil\n", ElementSize: 1u, ElementCount: 0x20u, Stream: v17);
      return 2;
    }
    v20 |= ((__int64 (__fastcall *)(__int64))v13)(a1: v19);
    if ( !VirtualFree(lpAddress: v13, dwSize: 0, dwFreeType: 0x8000u) )
      goto LABEL_31;
    v6 = i + v12;
    if ( ++v5 == 7 )
      break;
    if ( v6 - 497 <= 0xF )
      goto LABEL_31;
  }
  if ( v6 != 512 )
    goto LABEL_31;
  v18 = "ignition";
  if ( v20 != 0 )
    v18 = "misfire";
  puts(Buffer: v18);
  return v20 != 0;
}
```

Функция мейн требует ровно 1 аргумент. Гайд по использованию:

![Sparkshade · иллюстрация 9](assets/09.webp)

Заметим метод **антиотладки**:

```text
if ( IsDebuggerPresent() )
  {
    v9 = __acrt_iob_func(Ix: 2u);
    fwrite(
      Buffer: "debugger attached: detach or bypass IsDebuggerPresent\n",
      ElementSize: 1u,
      ElementCount: 0x36u,
      Stream: v9);
    return 3;
  }
```

> `IsDebuggerPresent` **- это функция Windows.**
>
> Она отвечает, подключён ли к программе отладчик: программа, которая останавливает код и показывает его по шагам. Если отладчик подключён, функция возвращает не ноль. Sparkshade вызывает её при запуске. Ненулевой ответ приводит к сообщению `debugger attached` и коду выхода `3`, до проверки искры программа не доходит. В отладчике после вызова в `EAX` видно `1`. Запись `0` в `EAX` до команды `test eax,eax` снимает эту одну проверку только в текущем запуске.

> **Для обхода можно использовать плагины типа Scylla, или изменить поле в структуре PEB, или же на лету пропатчить EAX/переход в эту функцию**

В данной точке программа также проверяет длинну строки-аргумента (искры):

```text
if ( strlen(Str: *(const char **)(a2 + 8)) != 44 )
```

Строка должна быть длиной 44 символа. Дальше программа будет готовить выделение памяти через `VirtualAlloc`, который будем ловить в отладчике:

![Sparkshade · иллюстрация 10](assets/10.webp)

Далее проанализируем зашифрованные 4 блока данных (для решения необязательно).

## Краткий анализ SPRK данных

Дамп `.spark` начинается с четырех записей. Первые четыре байта каждой - `53 50 52 4b`, это ASCII `SPRK`. Дальше идут версия `01`, номер блока, 2 нулевых байта флагов, длина тела 4 байтами (младший байт первый) и 4 нулевых байта. Номера и длины такие:

| Адрес в файле при базе `0x140000000` | Номер | Длина тела |
| --- | --- | --- |
| `0x140006000` | 3 | `0x60` = 96 |
| `0x140006070` | 4 | `0x60` = 96 |
| `0x1400060e0` | 5 | `0x80` = 128 |
| `0x140006170` | 6 | `0x80` = 128 |

Полный формат SPRK компонентов можно восстановить из логики циклов main: `v10` указывает на `unk_140006000` плюс смещение. Это начало секции `.spark`. Первые 16 байт там такие: `53 50 52 4B 01 03 00 00 60 00 00 00 00 00 00 00` Дальше идет тело:

| Смещение | Проверка в коде | Байт | Значение |
| --- | --- | --- | --- |
| 0 | dword равен `1263685715` | `53 50 52 4B` | текст `SPRK` |
| 4 | `v10[4] == 1` | `01` | версия |
| 5 | `v10[5] == v5` | `03` | номер катушки/блока, в первом проходе `v5` равен 3 Идет до 7 |
| 6 | `v10[6] == 0` | `00` | флаг |
| 7 | `v10[7] == 0` | `00` | флаг |
| 8 | 4 байта собираются в `v11` | `60 00 00 00` | длина тела, `0x60` = 96 |
| 12 | 4 байта равны нулю | `00 00 00 00` | пустое поле |

Длины тел: 96, 96, 128 и 128 байт. Вместе с заголовками секция занимает `0x200` байт.

В теле XOR применяется только к чётным байтам, считая с нуля внутри тела. Нечётные байты записаны как есть. После распаковки это обычный x64-код: `cmp` символа аргумента с константой, `setne` и накопление ошибки через `or`.

Зашифровано только тело записи. Первые 16 байт заголовка остаются как в файле, и индекс 𝑖 считается с нуля от начала тела. Байт тела 𝐶ᵢ переходит в байт кода 𝑃ᵢ через XOR:

![Формула 1](assets/formula-01@2x.webp)

Ключ зависит от номера катушки 𝑖𝑑 и от индекса (`номера 3-7 в v5`):

![Формула 2](assets/formula-02@2x.webp)

Здесь 61 = 3D₁₆ и 91 = 5B₁₆. В восьми битах вычитание 5B₁₆ совпадает со сложением A5₁₆:

![Формула 3](assets/formula-03@2x.webp)

Повторный XOR тем же ключом возвращает исходный байт, поэтому расшифровка записывается той же формулой.

![Sparkshade · иллюстрация 11](assets/11.webp)

![Sparkshade · иллюстрация 12](assets/12.webp)

Для первой катушки 𝑖𝑑 = 3, первый байт тела 𝐶₀ = 14₁₆:

![Формула 4](assets/formula-04@2x.webp)

![Формула 5](assets/formula-05@2x.webp)

48₁₆ - первый байт расшифрованного кода. Индекс 1 нечетный, поэтому 𝑘₁ = 0 и второй байт тела не меняется.

Отсюда берутся зашифрованные данные `unk_140006000` (`.spark секция`):

![Sparkshade · иллюстрация 13](assets/13.webp)

Адрес загруженных в память данных будет помещен в регистр `EAX/RAX` после выполнения `VirtualAlloc`. Поставим брейкпоинт на нашу main (`sub_140001780`) функцию в `x64dbg`:

```text
bp sparkshade.exe+1780
```

![Sparkshade · иллюстрация 14](assets/14.webp)

![Sparkshade · иллюстрация 15](assets/15.webp)

Дойдем до антиотладки и изменим EAX (в нашем случае RAX) на 0, что будет для программы означать, что она не под отладкой (так как функция `IsDebuggerPresent` вернула 0 в RAX, а не 1):

![Sparkshade · иллюстрация 16](assets/16.webp)

Далее мы должны пройти проверку на ввод 44 символов:

![Sparkshade · иллюстрация 17](assets/17.webp)

Следующая важная остановка - `VirtualAlloc`:

![Sparkshade · иллюстрация 18](assets/18.webp)

Из этого вызова мы будем понимать, по какому адресу в памяти будут расположены наши данные. Удобно поставить bp на `VirtualProtect`: в `RCX` будет адрес буфера, в `RDX` его длина. По адресу из RCX (Follow in dump) будет лежать распакованный набор данных

![Sparkshade · иллюстрация 19](assets/19.webp)

![Sparkshade · иллюстрация 20](assets/20.webp)

Эти данные представляют из себя шеллкод сравнения ввода и букв:

![Sparkshade · иллюстрация 21](assets/21.webp)

Проделаем подобную операцию с остановкой на `VirtualProtect`, переходом по адресу в RCX и просмотром дампа еще 3 раза:

![Sparkshade · иллюстрация 22](assets/22.webp)

![Sparkshade · иллюстрация 23](assets/23.webp)

![Sparkshade · иллюстрация 24](assets/24.webp)

| Номер | Индексы | Символы |
| --- | --- | --- |
| 3 | 0–8 | `DataCity{` |
| 4 | 9–18 | `sp4rksh4d3` |
| 5 | 19–31 | `_0dd_w1nd1ng5` |
| 6 | 32–43 | `_5t1ll_l1v3}` |

> `DataCity{sp4rksh4d3_0dd_w1nd1ng5_5t1ll_l1v3}`

![Sparkshade · иллюстрация 25](assets/25.webp)

Это наиболее простой способ получения флага с помощью отладки.
