"""HI-SCORE BUS — модель платы (источник истины)."""

from __future__ import annotations

INPUTS = ("COIN_A", "COIN_B", "RGB_R", "RGB_G", "LATCH", "SENSE", "ENABLE")


def eval_nodes(bits: tuple[int, ...]) -> dict[str, int]:
    """Узлы и индикаторы.

    Логика данных (как раньше, ядро):
      AND1  = COIN_A ∧ COIN_B          # вентиль
      OR1   = RGB_R  ∨ RGB_G           # вентиль
      XOR1  = AND1 ⊕ OR1               # вентиль
      NAND1 = ¬(LATCH ∧ SENSE)         # два NPN + pull-up (транзисторы!)
      DATA  = XOR1 ∧ NAND1 ∧ ENABLE    # → светодиод DATA (зелёный)

    Квалификатор съёма (клювой твист):
      STROBE = (RGB_R ⊕ RGB_G) ∧ ENABLE ∧ (COIN_A ∨ COIN_B)
               → светодиод STROBE (жёлтый)
      Флаговый бит = DATA, но ТОЛЬКО в тактах, где STROBE=1.
      Строки с STROBE=0 — шум анализатора, их выкидывают.

    Ловушки / декоративные LED:
      ERR  = (LATCH ∧ SENSE) ∨ (¬ENABLE ∧ COIN_A)   # красный, не флаг
      PWR  = 1                                      # всегда горит
    """
    coin_a, coin_b, rgb_r, rgb_g, latch, sense, enable = bits

    and1 = coin_a & coin_b
    or1 = rgb_r | rgb_g
    xor1 = and1 ^ or1
    nand1 = 1 - (latch & sense)
    data = xor1 & nand1 & enable

    strobe = (rgb_r ^ rgb_g) & enable & (coin_a | coin_b)
    err = (latch & sense) | ((1 - enable) & coin_a)
    pwr = 1

    return {
        "AND1": and1,
        "OR1": or1,
        "XOR1": xor1,
        "NAND1": nand1,
        "DATA": data,
        "STROBE": strobe,
        "ERR": err,
        "PWR": pwr,
    }


def data_bit(bits: tuple[int, ...]) -> int:
    return eval_nodes(bits)["DATA"]


def strobe_bit(bits: tuple[int, ...]) -> int:
    return eval_nodes(bits)["STROBE"]


def sample(bits: tuple[int, ...]) -> int | None:
    """Бит флага или None, если такт надо пропустить."""
    n = eval_nodes(bits)
    if n["STROBE"] != 1:
        return None
    return n["DATA"]
