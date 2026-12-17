# Chapman-Shaoxing case pipeline

Rebuilds `public/chapman/*.bin` and `src/content/chapman.json` from the PhysioNet
database "A large scale 12-lead electrocardiogram database for arrhythmia study" v1.0.0
(45,152 records, 500 Hz, 10 s, CC BY 4.0). Python 3 with numpy and scipy.

1. Download and unzip the database (2.5 GB) into `~/cs/raw/`:
   https://physionet.org/static/published-projects/ecg-arrhythmia/a-large-scale-12-lead-electrocardiogram-database-for-arrhythmia-study-1.0.0.zip
2. Put the PhysioNet Challenge 2021 label maps in `~/cs/` (`dx_mapping_scored.csv`,
   `dx_mapping_unscored.csv` from github.com/physionetchallenges/evaluation-2021). The
   dataset's own `ConditionNames_SNOMED-CT.csv` uses confusing acronyms (its "AF" is flutter).
3. `python3 headers.py` parses headers into `~/cs/headers.json` (id, age, sex, Dx codes mapped to abbreviations).
4. `python3 measure.py` → `~/cs/measured.json` (label rules in `classes.py`, signal metrics in `sig.py`).
5. `python3 select.py` → `~/cs/selected.json`.
6. `python3 export.py` → writes the app files. Then `npm test`.

## Selection rules (summary)

- **Clean labels only**: one rhythm label, plus at most the conduction/ectopy label that
  defines the class; ST–T, axis and voltage labels may accompany (shown to learners).
- **AF and flutter only from the Shaoxing part (JS00001–JS10646).** The Ningbo part labels
  ~7,600 records "atrial flutter" and none "atrial fibrillation", which is implausible, so
  its AF/flutter labels are excluded.
- **Noise filters**: no flat or saturated leads, no dropouts ≥ 80 ms, baseline wander
  < 1.2 mV, high-frequency (> 40 Hz) noise RMS < 60 µV in every lead, beat detector
  count consistent with the measured rate, stable beat morphology where expected.
- **Label consistency** with WaveMentor measurements: e.g. sinus bradycardia < 57/min,
  sinus tachycardia > 103/min, SVT ≥ 140/min and regular, AF clearly irregular, bundle
  branch block QRS ≥ 115 ms (estimate), LAFB axis −30° to −90°, paced QRS ≥ 120 ms.
- **Balance**: up to a target per diagnosis, best quality first, spread across age decades
  and both sexes.

Every case is a draft until approved individually by the clinical reviewer
(`npm run signoff -- cases`, `approve-case`, or `import` from the reviewer view).
