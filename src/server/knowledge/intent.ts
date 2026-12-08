/**
 * Works out what a question is about (its subject) and what the student wants (explain, define, summarise...), in English
 * or French, from words alone. No AI call: this runs on every question, so it must be free and instant.
 */

import { fold } from './text';

export type SubjectKind = 'biology' | 'physics' | 'chemistry' | 'mathematics' | 'computing' | 'geography' | 'history' | 'economics' | 'literature';
export type Intent = 'define' | 'explain' | 'summarise' | 'compare' | 'solve' | 'diagram' | 'quiz' | 'flashcards' | 'revise' | 'general';

const SUBJECT_WORDS: Record<SubjectKind, string[]> = {
  biology: 'cell cellule organelle mitochondria mitochondrie nucleus noyau dna adn rna arn gene gène genetics génétique protein protéine enzyme photosynthesis photosynthèse respiration osmosis osmose diffusion mitosis mitose meiosis méiose chromosome tissue tissu organ organe heart cœur coeur blood sang digestive digestion kidney rein liver foie hormone neuron neurone ecosystem écosystème species espèce evolution évolution plant plante leaf feuille root racine xylem xylème phloem phloème bacteria bactérie virus fungi champignon anatomy anatomie circulatory circulation'.split(' '),
  physics: 'mass masse weight poids density densité gravitational gravitationnel moment lever levier pulley poulie speed displacement déplacement inertia inertie friction frottement kinetic cinétique potential potentiel force motion mouvement velocity vitesse acceleration accélération newton momentum energy énergie work travail power puissance wave onde light lumière optics optique lens lentille mirror miroir reflection réflexion refraction réfraction current courant voltage tension resistance résistance circuit ohm magnet aimant magnetic magnétique electric électrique charge field champ gravity gravité pressure pression heat chaleur temperature température radioactivity radioactivité nuclear nucléaire frequency fréquence'.split(' '),
  chemistry: 'atom atome molecule molécule element élément compound composé reaction réaction bond liaison ionic ionique covalent covalente acid acide base alkali salt sel mole electron électron proton neutron isotope periodic périodique oxidation oxydation reduction réduction organic organique alkane alcane alkene alcène ester polymer polymère catalyst catalyseur equilibrium équilibre ph solution titration electrolysis électrolyse valency valence mechanism mécanisme'.split(' '),
  mathematics: 'equation équation algebra algèbre function fonction graph graphe derivative dérivée differentiate integral intégrale integrate calculus matrix matrice vector vecteur probability probabilité statistics statistique mean moyenne median médiane triangle angle circle cercle geometry géométrie trigonometry trigonométrie sine sinus cosine cosinus polynomial polynôme quadratic logarithm logarithme sequence suite series série factorise factoriser simplify simplifier solve résoudre proof preuve set ensemble'.split(' '),
  computing: 'algorithm algorithme program programme programming programmation code python javascript java variable loop boucle array tableau database base sql query requête network réseau topology topologie protocol protocole tcp ip binary binaire tree arbre stack pile queue file sorting tri search recherche flowchart organigramme pseudocode computer ordinateur cpu processor processeur memory mémoire software logiciel hardware matériel html internet'.split(' '),
  geography: 'map carte climate climat weather météo rainfall pluie river fleuve rivière mountain montagne relief population settlement urban urbain rural soil sol vegetation végétation volcano volcan earthquake séisme erosion érosion latitude longitude continent cameroon cameroun desert désert forest forêt savanna savane agriculture'.split(' '),
  history: 'history histoire war guerre colonial colonisation colonization independence indépendance empire kingdom royaume revolution révolution treaty traité century siècle reunification réunification slavery esclavage'.split(' '),
  economics: 'economics économie demand demande supply offre market marché price prix inflation gdp pib money monnaie bank banque trade commerce tax impôt elasticity élasticité unemployment chômage cost coût revenue profit firm entreprise accounting comptabilité ledger'.split(' '),
  literature: 'novel roman poem poème poetry poésie drama théâtre play pièce character personnage theme thème metaphor métaphore simile comparaison author auteur narrator narrateur plot intrigue stanza strophe tragedy tragédie comedy comédie'.split(' '),
};

const LOOKUP = new Map<string, SubjectKind>();
for (const [kind, list] of Object.entries(SUBJECT_WORDS) as [SubjectKind, string[]][]) for (const w of list) LOOKUP.set(fold(w), kind);

/** The subject a question is most likely about, or null when no subject word is in it. */
export function detectSubject(text: string): SubjectKind | null {
  const counts = new Map<SubjectKind, number>();
  for (const w of fold(text).split(' ')) {
    const kind = LOOKUP.get(w) ?? (w.length > 4 ? LOOKUP.get(w.replace(/s$/, '')) : undefined);
    if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  let best: SubjectKind | null = null;
  let n = 0;
  for (const [kind, c] of counts) if (c > n) [best, n] = [kind, c];
  return best;
}

const INTENTS: [Intent, RegExp][] = [
  ['flashcards', /\b(flash ?cards?|fiches?)\b/],
  ['quiz', /\b(quiz|test me|interroge|questions? (to|pour) (practi[cs]e|revise|reviser)|practice questions?|exercices?)\b/],
  ['diagram', /\b(diagram|diagramme|schema|label(l?ed)?|legende|draw|dessine|illustrat)/],
  ['summarise', /\b(summari[sz]e|summary|resume|resumer|synthese|key points|points cles|in short)\b/],
  ['compare', /\b(compare|comparer|difference|differences|distinguish|versus|vs)\b/],
  ['define', /^(what is|what are|define|definition|qu est ce que|qu est ce qu|definir|definis|c est quoi)\b/],
  ['solve', /\b(solve|resous|resoudre|calculate|calcule|calculer|find the value|work out|evaluate|simplify|factori[sz]e|prove|montre que|demontre)\b/],
  ['revise', /\b(revise|revision|reviser|weak|faible|what should i (study|revise)|que dois je reviser)\b/],
  ['explain', /\b(explain|explique|expliquer|how does|how do|why|pourquoi|comment)\b/],
];

/** What the student is asking for. */
export function detectIntent(text: string): Intent {
  const t = fold(text);
  for (const [intent, re] of INTENTS) if (re.test(t)) return intent;
  return 'general';
}

/** The kind of a catalogue subject id ('al-bio' -> 'biology'), or null for subjects with no kind (languages, law...). */
export function kindOfSubjectId(id: string): SubjectKind | null {
  if (/bio|food|agri/.test(id)) return 'biology';
  if (/physics|electronic/.test(id)) return 'physics';
  if (/chem/.test(id)) return 'chemistry';
  if (/math|stats|logic/.test(id)) return 'mathematics';
  if (/-cs|ict|swe-computer|information-systems|system-analysis|db|network|digital/.test(id)) return 'computing';
  if (/geo/.test(id)) return 'geography';
  if (/history|citizenship/.test(id)) return 'history';
  if (/econ|commerce|accounting|trade|marketing|entrepreneur/.test(id)) return 'economics';
  if (/english|literature/.test(id)) return 'literature';
  return null;
}

/**
 * Which of the student's subjects a question belongs to: the focus subject when there is one, else the subjects whose kind
 * matches the question. Empty means "search everything".
 */
export function subjectsForQuestion(text: string, studentSubjects: readonly string[], focus?: string): string[] {
  if (focus) return [focus];
  const kind = detectSubject(text);
  if (!kind) return [];
  return studentSubjects.filter((id) => kindOfSubjectId(id) === kind);
}
