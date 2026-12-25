# Restore drill log (W9)

Once a month, first working day: `scripts/restore.sh <latest date> <test db url>` → open the beta app against the test
project → compare with the live app. Update the date on the trust page (legal/trust.html) only after a drill that passed.

restore.sh prints the numbers of the restored copy. Check too that last night's backup run is green (Actions › backup).

Numbers to compare: projects · reports · checked items · photos (open 5 at random) · drawings (open 2 at random)

| date | backup used | minutes | projects | reports | items | photos | drawings | result | by |
|---|---|---|---|---|---|---|---|---|---|
