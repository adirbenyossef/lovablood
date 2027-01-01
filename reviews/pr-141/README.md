# Independent check of PR #141

`run.sh` runs the PR's own `repair.sh` with a real Claude Code, while its sign-in stays outside the container that
holds the PR's code. `verify.sh` then looks at the repaired app again: the vial against the folder, the check and the
oath against the PR's, and a held-out test that the agent never saw: about 200,000 cases above $30, where the PR's own sweep stops.

    ./run.sh setup              # about 3 minutes; needs Docker on an x86_64 computer
    ./run.sh repair rounding    # and: ./run.sh repair compile
    ./run.sh stop

Limits: $0.50 and 5 minutes for each call of Claude Code, and 4 calls for each repair.

`standin-claude.py` is not a model. It only tests the relay: `CLAUDE=$PWD/standin-claude.py ./run.sh repair rounding`.
`negative.sh` repeats the three cases from the first review. `attack.sh`, `probe2.sh`, `failopen.sh` and `fixes.sh` are the probes behind the first review. Run them inside the container,
with the path of `experiments/blood-sweat-tears`.
