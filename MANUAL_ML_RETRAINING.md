# Manual for ML Retraining (End-User)

This guide helps you add new incidents, label them, export labeled data, and retrain the Incident Classification ML model.

## 1) Add new raw incidents to MySQL
Choose one seed option:

1. UNSW-NB15 real data (if you have the CSV files ready):
```bash
node seed-unsw-real-data.mjs
```
2. Synthetic data (quick test, always works with the current schema):
```bash
node seed-synthetic-incidents.mjs
```

After seeding, go to the UI and use the new incidents.

## 2) Label incidents in the UI
1. Open **View Incidents**.
2. For each incident, choose the correct **Analyst label** (Human-confirmed type).
3. Click **Save Label**.

Saved labels are stored in MySQL (`incidents.userMlClass` + `incidents.labeledAt`).

## 3) Export newly labeled incidents (bridge)
Export only the labeled samples that were not exported before:
```bash
pnpm tsx scripts/export-labeled-incidents.ts
```

By default it writes:
- `ml_models/labeled_incidents.json`
- `ml_models/labeled_incidents.csv`

## 4) Retrain the ML model using the exported dataset
Run training and include the exported labeled data:
```bash
python3 train-ml-model.py --labeled-data ml_models/labeled_incidents.json
```

Training overwrites:
- `ml_models/incident_classifier.pkl`
- `ml_models/model_metadata.json`

## 5) Why Node.js automatically uses the new model
`mlClassifier.ts` runs the Python predictor script (`ml_models/predict.py`). That Python script loads the model from:
`ml_models/incident_classifier.pkl` each time you classify an incident.

So after training finishes, the next predictions automatically use the updated `.pkl` file.

