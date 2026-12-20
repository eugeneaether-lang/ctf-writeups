# I2 — Shift 214

The number engraved on a safe only identifies it within a branch. The morning archive contains two different metal plates numbered 214. The handoff snapshot contains Vera's card. The morning snapshot still has Mark's card at branch 17. Both customers have genuine receipts.

## Reconstruct the closing register

1. Open the duty desk at `/shift`. The receipts name the claimant and issuing branch. The transfer plan ties a physical plate to a destination hall. The tear-off stubs identify the last accepted journal document for each plate. The inventory counts physical keys.
2. Start a working copy from the opening snapshot. The handoff snapshot has already lost a plate. Follow each closing stub back to a snapshot head via the previous-document field. Include the witness of each document. Discard the two superseded branches even though their desk times and predecessor references look plausible.
3. Apply the confirmed documents in causal order. Independent steps can be interleaved. One valid sequence is the two receipt entries, the western seal, the eastern key transfer, the index import, the eastern seal and the two closing entries. The import clerk's clock reads 17:39 even though that document depends on later local readings.
4. At the import, the western plate is filed under `17/214`. The preview drops from two visible cards to one. Record the import document reference. The alternate draft that assigns the correct hall at this step never reached the closing stubs. Undoing a step restores the previous index and key counts.
5. Replay both chains to their stubs. Fill the statement with the incident reference, each receipt's physical plate, its final seal, the address from the transfer plan and the number of keys. Vera receives three keys for the River Hall at `31/214`. Mark receives one for the Lake Hall at `17/214`. The corrected index contains both cards.

`solution/solve.py BASE_URL` uses the downloadable case archive, the same replay forms and a fresh cookie jar. Its inputs come from player-visible records. Reference numbers differ across instances. Verification checks the journal heads, the actual collision, custody and the two inventory totals before reading the team's current flag.
