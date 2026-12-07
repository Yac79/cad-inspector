# Local test data

Extended smoke, browser-matrix and benchmark runs can use a large external STEP
model. Model files are not distributed with this repository and are ignored by
Git.

Place a local model here with a neutral name:

```text
test-data/large-test-model.stp
```

Alternatively set:

```powershell
$env:CAD_TEST_MODEL = "C:\path\to\large-test-model.stp"
```

The standard sample and STL tests do not require this file.
