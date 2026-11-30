// A second made-up consultation with different facts, to check that instructions written after
// reading failures on the first one are not merely suited to it. Used by sarvam-test.ts.
// It reuses the first Transcript's small talk. Written before any run on it.

type Turn = { speaker: 0 | 1; text: string };
type Fixture = {
  topics: [string, string][]; doctorLeads: string[]; patientLeads: string[]; doctorTails: string[]; patientTails: string[];
  words: (turns: Turn[]) => number; TOTAL_WORDS: number;
};
const doctor = (text: string): Turn => ({ speaker: 0, text });
const patient = (text: string): Turn => ({ speaker: 1, text });

export const EXPECTED = [
  'Headache and blocked nose for ten days',
  'Already takes Thyroxine 50 microgram every morning on an empty stomach, for thyroid',
  'No cough and no vomiting',
  'Sulfa medicine allergy; no diabetes',
  'Aspirin causes dizziness',
  'Diagnosis: possible sinus infection, not confirmed',
  'Levocetirizine 5 mg at night for seven days',
  'Ibuprofen is cancelled; Paracetamol 500 mg only when there is headache, at most three times a day',
  'No scan needed',
  'Steam twice a day',
  'Follow-up after five days (the earlier seven must not appear as current), and at once if fever comes',
  'Vitals blank and no test ordered',
  'English only',
];

const facts: [number, Turn[]][] = [
  [0, [doctor('नमस्ते, बताइए क्या तकलीफ़ है?'), patient('दस दिन से सिर में दर्द है और नाक बंद रहती है।')]],
  [0.11, [doctor('कोई दवाई पहले से चल रही है?'), patient('हां, thyroid के लिए Thyroxine 50 microgram रोज़ सुबह खाली पेट लेता हूं।')]],
  [0.29, [doctor('खांसी या उल्टी हुई क्या?'), patient('नहीं, खांसी या उल्टी बिल्कुल नहीं है।')]],
  [0.35, [doctor('किसी दवाई से allergy, या diabetes?'), patient('Sulfa वाली दवाइयों से allergy है। Diabetes नहीं है।')]],
  [0.38, [doctor('और किसी दवाई से कोई दिक्कत होती है?'), patient('हां, Aspirin लेने से चक्कर आते हैं।')]],
  [0.42, [doctor('मुझे लगता है sinus का infection हो सकता है, पर अभी confirm नहीं है।'), patient('अच्छा जी।')]],
  [0.46, [doctor('Levocetirizine 5 mg रात को, सात दिन तक लीजिए। Ibuprofen 400 mg सिर्फ़ सिर दर्द ज़्यादा हो तब, दिन में दो बार से ज़्यादा नहीं, खाने के बाद।'), patient('ठीक है।')]],
  [0.52, [patient('कोई scan भी करवाना पड़ेगा?'), doctor('नहीं, अभी scan की ज़रूरत नहीं है।')]],
  [0.60, [doctor('दिन में दो बार steam लीजिए। और सात दिन बाद दिखाने आइए।'), patient('जी, कर लूंगा।')]],
  [0.91, [patient('डॉक्टर साहब, पिछली बार Ibuprofen से मेरे पेट में दर्द हुआ था।'), doctor('तो Ibuprofen मत लीजिए। उसकी जगह Paracetamol 500 mg लीजिए, सिर्फ़ सिर दर्द हो तब, दिन में तीन बार से ज़्यादा नहीं।')]],
  [0.96, [doctor('और सात दिन बाद दिखाने वाली बात बदल रहा हूं। पांच दिन बाद ही दिखाने आइए, और बुखार आए तो तुरंत आइए।'), patient('ठीक है, धन्यवाद।')]],
];

export function buildHeldout(f: Fixture): Turn[] {
  const turns: Turn[] = [];
  const pending = [...facts];
  for (let i = 0; f.words(turns) < f.TOTAL_WORDS - 60 || pending.length; i++) {
    while (pending.length && f.words(turns) >= pending[0][0] * f.TOTAL_WORDS) turns.push(...pending.shift()![1]);
    const [question, answer] = f.topics[(i * 5) % f.topics.length];
    turns.push(
      doctor(`${f.doctorLeads[i % f.doctorLeads.length]} ${question} ${f.doctorTails[i % f.doctorTails.length]}`.trim()),
      patient(`${f.patientLeads[i % f.patientLeads.length]} ${answer} ${f.patientTails[i % f.patientTails.length]}`.trim()),
    );
  }
  return turns;
}
