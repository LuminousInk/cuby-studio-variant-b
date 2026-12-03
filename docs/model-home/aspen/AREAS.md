# Aspen (A101/A102) areas

Source: `docs/model-home/aspen/source/pdf-text.txt`. Values are the "NNN SF" labels in the text. Dimension callouts (e.g. `19' - 0"`) are ignored.

## Rooms

| Room | SF | Level |
|---|---:|---|
| 4 CAR GARAGE | 1056 | 1st |
| OFFICE | 275 | 1st |
| GYM | 275 | 1st |
| LIVING ROOM | 267 | 1st |
| BATHROOM #3 | 60 | 1st |
| POWDER | 21 | 1st |
| BEDROOM #3 | 163 | 1st |
| BATHROOM #2 | 49 | 1st |
| LAUNDRY | 60 | 1st |
| GREAT ROOM + KITCHEN | 1217 | 1st |
| FOYER | 78 | 1st |
| COAT CLOSET | 96 | 1st |
| HALL | 124 | 1st |
| HALL | 78 | 1st |
| CLOSET | 26 | 1st |
| DECK | 1181 | 1st |
| MST. BATH | 31 | 1st |
| BEDROOM #2 | 147 | 1st |
| MASTER BEDROOM | 145 | 1st |
| BEDROOM #4 | 199 | 1st |
| BEDROOM #5 | 519 | lower |
| BEDROOM #6 | 519 | lower |
| WC #1 | 16 | lower |
| WC #2 | 16 | lower |

## Sums

| Group | SF |
|---|---:|
| 1st level rooms, excluding garage and deck | 3311 |
| 1st level, garage | 1056 |
| 1st level, deck | 1181 |
| Lower level rooms (page 2) | 1070 |
| All labelled SF values | 6618 |

## Comparison with the architect's area calculation

| Architect line | Stated SF | From the text | Reproducible? |
|---|---:|---:|---|
| 1st floor area | 2781 | 3311 (all A101 room labels) | No. Labels run 530 SF over. |
| ADU area | 526 | no room is labelled ADU | No. |
| Lower level area | 1068 | 1070 (page 2 rooms) | No, 2 SF off. |
| Subtotal (house & ADU) | 4375 | 4381 (3311 + 1070) | No, 6 SF off. |
| Garage area | 1056 | 1056 | Yes, exact. |
| Deck area | 1181 | 1181 | Yes, exact. |
| Total | 6612 | 6618 | No, 6 SF off. |

## Notes

- Garage and deck match the architect's numbers exactly.
- The A101 room labels total 3311 SF. **Correction (orchestrator, checked against the A101 image):** the angled ADU wing is LIVING ROOM 267 + BEDROOM #4 199 + BATHROOM #3 60 = **526 SF, exactly the architect's ADU area**. Without it the house's 1st floor is 3311 - 526 = 2785 SF versus the stated 2781 SF (4 SF, likely rounding in the drawing). The original agent note used Bathroom #2 (49 SF) by mistake.
- Lower-level rooms come from page 2 ("LOWER FLOOR PLAN", A102), not A101. They sum to 1070 SF vs the stated 1068 SF.
- The residual 6 SF difference between the labelled total (6618) and the stated total (6612) appears at the lower level (2 SF) and in the 1st floor/ADU split (4 SF combined), not in the garage or deck.
- No pairings were ambiguous enough to mark `uncertain`; each SF label sits directly before its room name in reading order.
