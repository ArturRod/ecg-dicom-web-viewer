'use strict';
//Creates example/test_ecg.dcm, an invented ECG that does not belong to any patient. Run with: node example/create_test_ecg.js
//The waves are drawn with a formula, so the exact value of each measurement is known and the viewer can be checked with it.
const fs = require('fs');
const path = require('path');
const { data } = require('dcmjs');
const { DicomDict, DicomMetaDictionary } = data;

const SAMPLING_FREQUENCY = 500; //Hz
const SECONDS = 10;
const SENSITIVITY = 1; //uV of each bit.

//Measurements in ms, all the beats are the same:
const RR = 800; //75 BPM, 4 big squares.
const FIRST_BEAT = 200; //Start of the first P.
const P = [0, 100];
const QRS = [160, 250]; //PR 160 ms, QRS 90 ms.
const T = [330, 540]; //QT 380 ms.

//Start and end of the waves inside the QRS:
const Q = [QRS[0], 182];
const R = [176, 224]; //The peak is at 200 ms.
const S = [216, QRS[1]];

//Height of each wave in mV. III, aVR, aVL and aVF are calculated from I and II:
const HEIGHTS = {
  I: { P: 0.08, Q: -0.05, R: 0.65, S: -0.1, T: 0.2 },
  II: { P: 0.12, Q: -0.06, R: 1, S: -0.12, T: 0.3 },
  V1: { P: 0.05, Q: 0, R: 0.2, S: -0.9, T: -0.05 },
  V2: { P: 0.07, Q: 0, R: 0.5, S: -1.4, T: 0.35 },
  V3: { P: 0.08, Q: 0, R: 0.9, S: -0.9, T: 0.4 },
  V4: { P: 0.08, Q: -0.03, R: 1.5, S: -0.45, T: 0.4 },
  V5: { P: 0.08, Q: -0.08, R: 1.4, S: -0.2, T: 0.3 },
  V6: { P: 0.08, Q: -0.08, R: 1, S: -0.06, T: 0.2 }
};

//Lead codes of ISO/IEEE 11073 (MDC):
const LEADS = {
  I: '2:1',
  II: '2:2',
  III: '2:61',
  aVR: '2:62',
  aVL: '2:63',
  aVF: '2:64',
  V1: '2:3',
  V2: '2:4',
  V3: '2:5',
  V4: '2:6',
  V5: '2:7',
  V6: '2:8'
};

//Wave that starts and ends exactly at 0. With skew > 1 the peak is later, as in the T:
function wave(ms, [start, end], skew = 1) {
  if (ms <= start || ms >= end) return 0;
  return (1 - Math.cos(2 * Math.PI * ((ms - start) / (end - start)) ** skew)) / 2;
}

//Bits of a lead at a moment of the recording:
function bits(lead, ms) {
  const beat = ms < FIRST_BEAT ? -1 : (ms - FIRST_BEAT) % RR;
  const h = HEIGHTS[lead];
  const mv = h.P * wave(beat, P) + h.Q * wave(beat, Q) + h.R * wave(beat, R) + h.S * wave(beat, S) + h.T * wave(beat, T, 1.4);
  return Math.round((mv * 1000) / SENSITIVITY);
}

function sample(ms) {
  const I = bits('I', ms);
  const II = bits('II', ms);
  const limb = [I, II, II - I, -(I + II) / 2, I - II / 2, II - I / 2].map(Math.round);
  return [...limb, ...['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map(lead => bits(lead, ms))];
}

//Axis of the QRS with the net height of I and aVF:
function axis() {
  const net = lead => HEIGHTS[lead].Q + HEIGHTS[lead].R + HEIGHTS[lead].S;
  return Math.round((Math.atan2(((net('II') - net('I') / 2) * 2) / Math.sqrt(3), net('I')) * 180) / Math.PI);
}

const code = (CodeValue, CodingSchemeDesignator, CodeMeaning) => ({ CodeValue, CodingSchemeDesignator, CodeMeaning });

function annotation(CodeMeaning, value, unit) {
  return {
    ReferencedWaveformChannels: [1, 0],
    MeasurementUnitsCodeSequence: [code(unit, 'UCUM', unit)],
    ConceptNameCodeSequence: [code(CodeMeaning.toUpperCase().replace(/ /g, '_'), '99ECGWEB', CodeMeaning)],
    NumericValue: [value]
  };
}

function create() {
  const samples = SAMPLING_FREQUENCY * SECONDS;
  const names = Object.keys(LEADS);
  const signal = new Int16Array(samples * names.length);
  for (let i = 0; i < samples; i++) signal.set(sample((i * 1000) / SAMPLING_FREQUENCY), i * names.length);

  const SOPClassUID = '1.2.840.10008.5.1.4.1.1.9.1.1'; //Sop12LeadECGWaveformStorage
  const SOPInstanceUID = '2.25.271828182845904523536028747135266249775';
  const dataset = {
    SOPClassUID,
    SOPInstanceUID,
    StudyInstanceUID: '2.25.271828182845904523536028747135266249776',
    SeriesInstanceUID: '2.25.271828182845904523536028747135266249777',
    StudyDate: '20260101',
    StudyTime: '100000',
    ContentDate: '20260101',
    ContentTime: '100000',
    AcquisitionDateTime: '20260101100000',
    AccessionNumber: '',
    Modality: 'ECG',
    Manufacturer: 'ecg-dicom-web-viewer',
    ReferringPhysicianName: '',
    StudyID: '1',
    SeriesNumber: 1,
    InstanceNumber: 1,
    PatientName: 'Invented^ECG',
    PatientID: 'EXAMPLE-1',
    PatientBirthDate: '19760101',
    PatientSex: 'M',
    PatientAge: '050Y',
    PatientSize: 1.75,
    PatientWeight: 75,
    PatientComments: 'Invented signal, it does not belong to any patient',
    AcquisitionContextSequence: [],
    WaveformSequence: [
      {
        _vrMap: { WaveformData: 'OW' },
        WaveformOriginality: 'ORIGINAL',
        NumberOfWaveformChannels: names.length,
        NumberOfWaveformSamples: samples,
        SamplingFrequency: SAMPLING_FREQUENCY,
        MultiplexGroupLabel: 'RHYTHM',
        ChannelDefinitionSequence: names.map(name => ({
          ChannelSourceSequence: [code(LEADS[name], 'MDC', `Lead ${name}`)],
          ChannelSensitivity: SENSITIVITY,
          ChannelSensitivityUnitsSequence: [code('uV', 'UCUM', 'microvolt')],
          ChannelSensitivityCorrectionFactor: 1,
          ChannelBaseline: 0,
          ChannelSampleSkew: 0,
          WaveformBitsStored: 16
        })),
        WaveformBitsAllocated: 16,
        WaveformSampleInterpretation: 'SS',
        WaveformData: [signal.buffer]
      }
    ],
    WaveformAnnotationSequence: [
      annotation('Heart Rate', 60000 / RR, '/min'),
      annotation('P Duration', P[1] - P[0], 'ms'),
      annotation('PR Interval', QRS[0] - P[0], 'ms'),
      annotation('QRS Duration', QRS[1] - QRS[0], 'ms'),
      annotation('QT Interval', T[1] - QRS[0], 'ms'),
      annotation('QTc Interval', Math.round((T[1] - QRS[0]) / Math.sqrt(RR / 1000)), 'ms'), //Bazett
      annotation('QRS Axis', axis(), 'deg')
    ]
  };
  const meta = {
    FileMetaInformationVersion: [new Uint8Array([0, 1]).buffer],
    MediaStorageSOPClassUID: SOPClassUID,
    MediaStorageSOPInstanceUID: SOPInstanceUID,
    TransferSyntaxUID: '1.2.840.10008.1.2.1', //Explicit VR Little Endian
    ImplementationClassUID: '2.25.271828182845904523536028747135266249778'
  };
  const dicom = new DicomDict(DicomMetaDictionary.denaturalizeDataset(meta));
  dicom.dict = DicomMetaDictionary.denaturalizeDataset(dataset);
  return Buffer.from(dicom.write());
}

if (require.main === module) fs.writeFileSync(path.join(__dirname, 'test_ecg.dcm'), create());

module.exports = { create };
