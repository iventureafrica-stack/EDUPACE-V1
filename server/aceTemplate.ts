export interface AceSubjectTemplate {
  code: string;
  name: string;
  category: string;
  academicLevel: string;
  credits: number;
  isElective: boolean;
  isEarlyLearning: boolean;
  description: string;
  paceCategories: string[];
  progressionRules: string;
  units: { title: string; paceRef: string; level: string; summary: string }[];
}

export const ACE_SUBJECT_TEMPLATE: AceSubjectTemplate[] = [
  {
    code: 'MTH-ACE',
    name: 'Mathematics',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Individualized mathematics track covering foundational arithmetic through trigonometry and business mathematics. All references are non-copyrighted catalogue markers.',
    paceCategories: [
      'Arithmetic',
      'Pre-Algebra',
      'Algebra I',
      'Algebra II',
      'Geometry',
      'Trigonometry',
      'Business Mathematics',
    ],
    progressionRules: 'Supervisor verification required before advancing to the next approved unit.',
    units: [
      { title: 'Arithmetic Foundations', paceRef: 'MTH-U1', level: 'Level A', summary: 'Number sense, operations, fractions, decimals, and ratios.' },
      { title: 'Pre-Algebra & Equations', paceRef: 'MTH-U2', level: 'Level B', summary: 'Signed numbers, expressions, linear equations, and inequalities.' },
      { title: 'Algebra I & Graphing', paceRef: 'MTH-U3', level: 'Level C', summary: 'Functions, slope-intercept form, systems, and factoring.' },
      { title: 'Geometry & Trigonometry', paceRef: 'MTH-U4', level: 'Level D', summary: 'Proofs, congruence, area/volume, and right-triangle ratios.' },
      { title: 'Business Mathematics', paceRef: 'MTH-U5', level: 'Level E', summary: 'Budgeting, percentages, interest, and financial reasoning.' },
    ],
  },
  {
    code: 'ENG-ACE',
    name: 'English',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Language arts covering grammar, reading comprehension, composition, punctuation, and structured writing.',
    paceCategories: [
      'Grammar',
      'Reading Comprehension',
      'Composition',
      'Punctuation',
      'Creative Writing',
    ],
    progressionRules: 'Supervisor review of written compositions and comprehension checks required.',
    units: [
      { title: 'Grammar & Sentence Structure', paceRef: 'ENG-U1', level: 'Level A', summary: 'Parts of speech, clauses, agreement, and syntax.' },
      { title: 'Punctuation & Mechanics', paceRef: 'ENG-U2', level: 'Level B', summary: 'End marks, commas, quotation rules, and paragraph formatting.' },
      { title: 'Reading Comprehension', paceRef: 'ENG-U3', level: 'Level C', summary: 'Main idea, inference, tone, and evidence-based responses.' },
      { title: 'Composition & Creative Writing', paceRef: 'ENG-U4', level: 'Level D', summary: 'Expository essays, narrative voice, drafting, and editing.' },
    ],
  },
  {
    code: 'WRD-ACE',
    name: 'Word Building',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Spelling patterns, vocabulary acquisition, word recognition, and etymology-based word development.',
    paceCategories: ['Spelling', 'Vocabulary', 'Word Recognition', 'Word Development'],
    progressionRules: 'Demonstrated accuracy in weekly spelling and vocabulary review approved by supervisor.',
    units: [
      { title: 'Spelling Patterns & Phonics', paceRef: 'WRD-U1', level: 'Level A', summary: 'Vowel teams, consonant blends, and syllable rules.' },
      { title: 'Vocabulary & Context Clues', paceRef: 'WRD-U2', level: 'Level B', summary: 'Synonyms, antonyms, and academic vocabulary.' },
      { title: 'Roots, Prefixes & Suffixes', paceRef: 'WRD-U3', level: 'Level C', summary: 'Morphology and analytical word building.' },
    ],
  },
  {
    code: 'LIT-ACE',
    name: 'Literature and Creative Writing',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Literary appreciation, basic literature analysis, reading interpretation, and original creative writing.',
    paceCategories: [
      'Literature Studies',
      'Basic Literature',
      'Creative Writing',
      'Reading and Interpretation',
    ],
    progressionRules: 'Portfolio reflection and supervisor commentary required.',
    units: [
      { title: 'Story Elements & Setting', paceRef: 'LIT-U1', level: 'Level A', summary: 'Character, plot arc, conflict, and theme.' },
      { title: 'Reading & Interpretation', paceRef: 'LIT-U2', level: 'Level B', summary: 'Figurative language, imagery, and thoughtful critique.' },
      { title: 'Original Creative Writing', paceRef: 'LIT-U3', level: 'Level C', summary: 'Short stories, reflective prose, and revision workshops.' },
    ],
  },
  {
    code: 'SCI-ACE',
    name: 'Science',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Inquiry-driven science spanning general science, animal science, biology, chemistry, physical science, and physics.',
    paceCategories: [
      'General Science',
      'Animal Science',
      'Biology',
      'Chemistry',
      'Physical Science',
      'Physics',
    ],
    progressionRules: 'Lab/observation notes and supervisor check required per unit.',
    units: [
      { title: 'General & Animal Science', paceRef: 'SCI-U1', level: 'Level A', summary: 'Living systems, classification, habitats, and observation.' },
      { title: 'Biology Essentials', paceRef: 'SCI-U2', level: 'Level B', summary: 'Cells, body systems, ecology, and genetics overview.' },
      { title: 'Physical Science & Chemistry', paceRef: 'SCI-U3', level: 'Level C', summary: 'Matter, periodic patterns, reactions, and energy.' },
      { title: 'Foundations of Physics', paceRef: 'SCI-U4', level: 'Level D', summary: 'Motion, forces, waves, electricity, and simple machines.' },
    ],
  },
  {
    code: 'SOC-ACE',
    name: 'Social Studies',
    category: 'Core',
    academicLevel: 'Multi-level (Readiness-placed)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'History, geography, civics, government, and introductory economics framed around local and global citizenship.',
    paceCategories: ['History', 'Geography', 'Civics', 'Government', 'Economics'],
    progressionRules: 'Supervisor verification of map skills, essays, and unit reviews.',
    units: [
      { title: 'World & Regional Geography', paceRef: 'SOC-U1', level: 'Level A', summary: 'Continents, climates, cartography, and communities.' },
      { title: 'Historical Perspectives', paceRef: 'SOC-U2', level: 'Level B', summary: 'Timelines, primary sources, and major turning points.' },
      { title: 'Civics & Government', paceRef: 'SOC-U3', level: 'Level C', summary: 'Citizenship, institutions, and civic responsibility.' },
      { title: 'Economics Basics', paceRef: 'SOC-U4', level: 'Level D', summary: 'Needs, wants, production, trade, and stewardship.' },
    ],
  },
  {
    code: 'BIB-ACE',
    name: 'Biblical Studies',
    category: 'Core',
    academicLevel: 'Multi-level (Optional school configuration)',
    credits: 1,
    isElective: false,
    isEarlyLearning: false,
    description:
      'Survey-based biblical literacy and character reflection. Scripture memory and personal reflection remain unscored and unranked.',
    paceCategories: [
      'Bible Reading',
      'Old Testament Survey',
      'New Testament Survey',
      'Life of Christ',
      'Christian Growth',
    ],
    progressionRules: 'Completion reviewed qualitatively by supervisor; spiritual reflection is never ranked.',
    units: [
      { title: 'Old Testament Survey', paceRef: 'BIB-U1', level: 'Level A', summary: 'Key themes, historical flow, and wisdom literature.' },
      { title: 'New Testament Survey & Life of Christ', paceRef: 'BIB-U2', level: 'Level B', summary: 'Gospels overview, parables, and early church history.' },
      { title: 'Character & Christian Growth', paceRef: 'BIB-U3', level: 'Level C', summary: 'Personal reflection, integrity, service, and stewardship.' },
    ],
  },
  {
    code: 'ELC-ACC',
    name: 'Accounting & General Business',
    category: 'Elective',
    academicLevel: 'Upper Secondary',
    credits: 0.5,
    isElective: true,
    isEarlyLearning: false,
    description: 'Introductory bookkeeping, ledgers, budgeting, and entrepreneurial fundamentals.',
    paceCategories: ['Accounting', 'General Business'],
    progressionRules: 'Configurable by academic administrator.',
    units: [
      { title: 'Accounting Basics', paceRef: 'ACC-U1', level: 'Elective', summary: 'Assets, liabilities, equity, and balanced entries.' },
      { title: 'General Business Operations', paceRef: 'BUS-U1', level: 'Elective', summary: 'Planning, customer value, and ethical trade.' },
    ],
  },
  {
    code: 'ELC-MUS',
    name: 'Music & Speech',
    category: 'Elective',
    academicLevel: 'All Levels',
    credits: 0.5,
    isElective: true,
    isEarlyLearning: false,
    description: 'Foundational music theory, appreciation, vocal clarity, and public speaking.',
    paceCategories: ['Music', 'Speech'],
    progressionRules: 'Configurable by academic administrator.',
    units: [
      { title: 'Music Appreciation & Rhythm', paceRef: 'MUS-U1', level: 'Elective', summary: 'Notation basics, tempo, listening, and harmony.' },
      { title: 'Speech & Presentation', paceRef: 'SPH-U1', level: 'Elective', summary: 'Structuring speeches, clarity, posture, and listening.' },
    ],
  },
  {
    code: 'ELC-HLT',
    name: 'Health',
    category: 'Elective',
    academicLevel: 'All Levels',
    credits: 0.5,
    isElective: true,
    isEarlyLearning: false,
    description: 'Nutrition, physical wellness, safety, and healthy daily habits.',
    paceCategories: ['Health'],
    progressionRules: 'Configurable by academic administrator.',
    units: [
      { title: 'Personal Wellness & Nutrition', paceRef: 'HLT-U1', level: 'Elective', summary: 'Balanced habits, rest, hygiene, and safety awareness.' },
    ],
  },
  {
    code: 'ELC-FRN',
    name: 'French',
    category: 'Elective',
    academicLevel: 'Beginner to Intermediate',
    credits: 0.5,
    isElective: true,
    isEarlyLearning: false,
    description: 'Conversational French, listening, reading, and everyday vocabulary.',
    paceCategories: ['French'],
    progressionRules: 'Configurable by academic administrator.',
    units: [
      { title: 'Greetings & Everyday Expressions', paceRef: 'FRN-U1', level: 'Beginner', summary: 'Core phrases, numbers, family, and school life.' },
    ],
  },
  {
    code: 'ELC-SPN',
    name: 'Spanish',
    category: 'Elective',
    academicLevel: 'Beginner to Intermediate',
    credits: 0.5,
    isElective: true,
    isEarlyLearning: false,
    description: 'Conversational Spanish, pronunciation, grammar essentials, and reading.',
    paceCategories: ['Spanish'],
    progressionRules: 'Configurable by academic administrator.',
    units: [
      { title: 'Introductory Spanish', paceRef: 'SPN-U1', level: 'Beginner', summary: 'Pronunciation, introductions, and daily communication.' },
    ],
  },
  {
    code: 'ERL-RDG',
    name: 'Early Learning & Reading Development',
    category: 'Early Learning',
    academicLevel: 'Foundation',
    credits: 1,
    isElective: false,
    isEarlyLearning: true,
    description:
      'Optional early-learning phonics, phonemic awareness, motor readiness, and joyful reading-development pathway.',
    paceCategories: ['Reading Readiness', 'Phonics', 'Guided Reading'],
    progressionRules: 'Individualized supervisor readiness observation without ranking.',
    units: [
      { title: 'Sound Recognition & Blending', paceRef: 'ERL-U1', level: 'Foundation', summary: 'Initial sounds, rhyming, and letter formation.' },
      { title: 'Early Guided Reading', paceRef: 'ERL-U2', level: 'Foundation', summary: 'Sight words, short stories, and oral comprehension.' },
    ],
  },
];
