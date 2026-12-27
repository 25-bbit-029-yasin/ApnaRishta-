// Stored values stay in English; these turn them into the selected language
const QUAL = {
  'Matric / SSC': ['qMatric'], 'Intermediate (FA / FSc / ICS / ICom)': ['qInter', 'FA / FSc / ICS / ICom'], 'Diploma / Associate Degree': ['qDiploma'],
  'Bachelors (BA / BSc / BS / BBA)': ['qBach', 'BA / BSc / BS / BBA'], 'Masters (MA / MSc / MS / MBA / MPhil)': ['qMaster', 'MA / MSc / MS / MBA / MPhil'],
  'MBBS / BDS / Pharm-D': ['qMedical', 'MBBS / BDS / Pharm-D'], 'Engineering (BE / BSc Engg)': ['qEng', 'BE / BSc'], 'CA / ACCA / CFA': ['qCA', 'CA / ACCA / CFA'],
  'LLB / LLM (Law)': ['qLaw', 'LLB / LLM'], 'PhD / Doctorate': ['qPhD'],
};
const VALUES = {
  'Islam (Sunni)': 'relSunni', 'Islam (Shia)': 'relShia', 'Islam (Ahl-e-Hadith)': 'relAhlHadith', Islam: 'relIslam', Christianity: 'relChristian', Hinduism: 'relHindu', Sikhism: 'relSikh', Other: 'relOther',
  'Own House': 'optOwnHouse', 'Family Joint House': 'optJointHouse', Rented: 'optRented', 'Overseas Residence': 'optOverseas',
  Single: 'optNeverMarried', Divorced: 'optDivorced', Widowed: 'optWidowed', Khula: 'optKhula',
  'Public Approved Members': 'optVisPublic', 'Verified Members Only': 'optVisVerified', 'Private / Hidden': 'optVisPrivate',
  Completed: 'completedStatus', Continuing: 'continuingStatus', Female: 'optFemale', Male: 'optMale',
  pending: 'stPending', accepted: 'stAccepted', rejected: 'stRejected', withdrawn: 'stWithdrawn',
};
export const label = (t, value) => {
  const cls = /^Class (\d)/.exec(value || '');
  if (cls) return `${t.qClass} ${cls[1]}`;
  const q = QUAL[value];
  if (q) return q[1] ? `${t[q[0]]} (${q[1]})` : t[q[0]];
  return (VALUES[value] && t[VALUES[value]]) || value || '';
};
export const heightLabel = (t, value) => (value ? `${String(value).split(' ')[0]} ${t.feetWord}` : '');
export const fill = (text, name) => text.replace('{name}', name);
