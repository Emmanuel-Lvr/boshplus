/**
 * The French of BoshPlus Codes: tasks, examples, reading questions and hints. The code itself stays in English, as it does in the
 * exam. Keyed by the ids of the English data, and a test checks that nothing is missing. Needs a native speaker's check.
 */

/** Each coding task: its title, what to do, and a nudge. */
export const TASKS_FR: Record<string, readonly [title: string, brief: string, hint: string]> = {
  'py-hello-name': ['Saluer par le nom', 'Demande le nom de la personne avec input(), puis affiche Hello, suivi du nom et d’un point d’exclamation.', 'print() peut assembler des textes avec +, ou prendre plusieurs choses séparées par des virgules. Attention à l’espace après la virgule de « Hello, ».'],
  'py-double': ['Le double', 'Écris une fonction double(n) qui renvoie n multiplié par 2.', 'Une fonction rend sa réponse avec return. La multiplication s’écrit *.'],
  'py-area': ['Aire d’un rectangle', 'Écris une fonction rectangle_area(width, height) qui renvoie l’aire d’un rectangle (largeur et hauteur).', 'L’aire d’un rectangle est sa largeur multipliée par sa hauteur.'],
  'py-even': ['Pair ou impair', 'Écris une fonction is_even(n) qui renvoie True si n est pair et False s’il est impair.', 'L’opérateur % donne le reste d’une division. Un nombre pair divisé par 2 laisse 0.'],
  'py-grade': ['De la note à la mention', 'Écris une fonction grade(mark) qui renvoie "A" à partir de 70, "B" de 50 à 69, "C" de 40 à 49, et "F" en dessous.', 'Teste d’abord la limite la plus haute, puis utilise elif pour les suivantes. else prend tout ce qui reste.'],
  'py-sum-to': ['Additionner jusqu’à n', 'Écris une fonction sum_to(n) qui renvoie 1 + 2 + 3 + ... + n. Pour 0, elle doit renvoyer 0.', 'for i in range(1, n + 1): va de 1 à n. Ajoute i à total à chaque tour.'],
  'py-vowels': ['Compter les voyelles', 'Écris une fonction count_vowels(text) qui renvoie combien de lettres du texte sont a, e, i, o ou u. Les majuscules comptent aussi.', 'Une boucle for peut parcourir un texte lettre par lettre. text.lower() met tout en minuscules, et on peut chercher une lettre dans "aeiou" avec in.'],
  'py-largest': ['Trouver le plus grand', 'Écris une fonction largest(numbers) qui renvoie le plus grand nombre d’une liste. Fais-le avec une boucle, sans utiliser max().', 'Garde dans best le plus grand nombre vu jusque-là. Quand tu en rencontres un plus grand, remplace best par lui.'],
  'py-palindrome': ['Est-ce un palindrome ?', 'Écris une fonction is_palindrome(word) qui renvoie True si le mot se lit pareil à l’envers. Ignore les majuscules : "Racecar" compte.', 'word[::-1] donne le mot à l’envers, et word.lower() met tout en minuscules. Compare les deux.'],
  'py-linear-search': ['Recherche linéaire', 'Écris une fonction find_index(items, target) qui renvoie la position de target dans la liste, ou -1 s’il n’y est pas. Regarde les éléments un par un, depuis le début.', 'for i in range(len(items)): donne chaque position. Si items[i] est égal à target, renvoie i tout de suite. Ne renvoie -1 qu’après la boucle.'],
  'js-double': ['Le double', 'Écris une fonction double(n) qui renvoie n multiplié par 2.', 'Une fonction rend sa réponse avec return. La multiplication s’écrit *.'],
  'js-even': ['Pair ou impair', 'Écris une fonction isEven(n) qui renvoie true si n est pair et false s’il est impair.', 'L’opérateur % donne le reste d’une division. Un nombre pair divisé par 2 laisse 0.'],
  'js-grade': ['De la note à la mention', 'Écris une fonction grade(mark) qui renvoie "A" à partir de 70, "B" de 50 à 69, "C" de 40 à 49, et "F" en dessous.', 'Teste d’abord la limite la plus haute, puis utilise else if pour les suivantes. Un dernier else prend tout ce qui reste.'],
  'js-sum-to': ['Additionner jusqu’à n', 'Écris une fonction sumTo(n) qui renvoie 1 + 2 + 3 + ... + n. Pour 0, elle doit renvoyer 0.', 'for (let i = 1; i <= n; i++) va de 1 à n. Ajoute i à total à chaque tour.'],
  'js-vowels': ['Compter les voyelles', 'Écris une fonction countVowels(text) qui renvoie combien de lettres du texte sont a, e, i, o ou u. Les majuscules comptent aussi.', 'Une boucle for...of parcourt un texte lettre par lettre. text.toLowerCase() met tout en minuscules, et "aeiou".includes(letter) te dit si une lettre est une voyelle.'],
  'js-largest': ['Trouver le plus grand', 'Écris une fonction largest(numbers) qui renvoie le plus grand nombre d’un tableau. Fais-le avec une boucle, sans utiliser Math.max().', 'Garde dans best le plus grand nombre vu jusque-là. Quand tu en rencontres un plus grand, remplace best par lui.'],
  'js-fizzbuzz': ['Fizz Buzz', 'Écris une fonction fizzBuzz(n) qui renvoie "FizzBuzz" si n est divisible par 3 et par 5, "Fizz" s’il est divisible par 3, "Buzz" s’il est divisible par 5, et sinon le nombre lui-même.', 'Teste d’abord le cas « les deux », sinon un nombre comme 15 s’arrête au premier test. n % 3 === 0 veut dire que n est divisible par 3.'],
  'js-reverse': ['Un mot à l’envers', 'Écris une fonction reverseText(text) qui renvoie le texte avec ses lettres dans l’ordre inverse.', 'Tu peux construire la réponse lettre par lettre, en ajoutant chaque nouvelle lettre au début. Ou bien coupe le texte en lettres, retourne le tableau et recolle-le.'],
  'cpp-double': ['Le double', 'Écris une fonction doubleIt(n) qui renvoie n multiplié par 2. N’écris pas main : il est ajouté pour toi.', 'Une fonction rend sa réponse avec return. La multiplication s’écrit *.'],
  'cpp-biggest': ['Le plus grand des deux', 'Écris une fonction biggest(a, b) qui renvoie le plus grand de deux nombres entiers.', 'Utilise if (a > b) pour choisir lequel renvoyer. S’ils sont égaux, les deux conviennent.'],
  'cpp-even': ['Pair ou impair', 'Écris une fonction isEven(n) qui renvoie true si n est pair et false s’il est impair. (C++ affiche 1 pour true et 0 pour false.)', 'L’opérateur % donne le reste d’une division. Un nombre pair divisé par 2 laisse 0.'],
  'cpp-grade': ['De la note à la mention', "Écris une fonction grade(mark) qui renvoie la lettre 'A' à partir de 70, 'B' de 50 à 69, 'C' de 40 à 49, et 'F' en dessous.", "Teste d’abord la limite la plus haute, puis utilise else if pour les suivantes. Une lettre s’écrit entre apostrophes, comme 'B'."],
  'cpp-sum-to': ['Additionner jusqu’à n', 'Écris une fonction sumTo(n) qui renvoie 1 + 2 + 3 + ... + n. Pour 0, elle doit renvoyer 0.', 'for (int i = 1; i <= n; i++) va de 1 à n. Ajoute i à total à chaque tour.'],
  'cpp-factorial': ['Factorielle', 'Écris une fonction factorial(n) qui renvoie n! = 1 x 2 x 3 x ... x n. La factorielle de 0 est 1.', 'Commence avec result à 1 et multiplie-le par i pour chaque i de 2 à n. Pour 0 et 1 la boucle ne fait rien, et c’est juste.'],
  'cpp-count-even': ['Compter les nombres pairs', 'Écris une fonction countEven(numbers, size) qui renvoie combien des size premiers nombres du tableau sont pairs.', 'for (int i = 0; i < size; i++) passe par chaque position. numbers[i] est le nombre à la position i, et numbers[i] % 2 == 0 est vrai pour un nombre pair.'],
  'cpp-power': ['Puissances', 'Écris une fonction power(base, exponent) qui renvoie base multiplié par lui-même exponent fois, sans utiliser pow(). Tout nombre à la puissance 0 vaut 1.', 'Commence avec result à 1 et fais une boucle qui tourne exponent fois, en multipliant result par base à chaque tour.'],
  'sql-all': ['Tout afficher', 'Affiche toutes les colonnes de toutes les lignes de la table students.', 'SELECT * FROM nom_de_la_table; affiche toutes les colonnes. L’étoile veut dire « toutes ».'],
  'sql-names': ['Seulement les noms', 'Affiche seulement la colonne name de la table students.', 'Mets le nom de la colonne après SELECT à la place de l’étoile : SELECT colonne FROM table;'],
  'sql-pass': ['Qui a réussi ?', 'Affiche les noms (name) des élèves qui ont 50 ou plus.', 'WHERE vient après le nom de la table et ne garde que les lignes qui conviennent : WHERE mark >= 50.'],
  'sql-order': ['Les meilleurs d’abord', 'Affiche chaque nom (name) et sa note (mark), la note la plus haute en premier.', 'ORDER BY mark DESC met les plus grandes notes en haut. DESC veut dire décroissant.'],
  'sql-count': ['Combien ont échoué ?', 'Compte combien d’élèves ont moins de 50.', 'COUNT(*) compte les lignes. Ajoute un WHERE après le nom de la table pour ne compter que les notes basses.'],
  'sql-average': ['La moyenne de la classe', 'Affiche la moyenne des notes de tous les élèves, arrondie à 1 décimale.', 'AVG(mark) donne la moyenne. Mets-la dans ROUND(..., 1) pour garder une décimale.'],
  'sql-group': ['Élèves par classe', 'Affiche chaque classe (class) et le nombre d’élèves qu’elle compte.', 'GROUP BY class fait une ligne par classe, et COUNT(*) compte les élèves de chaque groupe. Affiche aussi la colonne class.'],
  'sql-join': ['L’élève et son professeur', 'Affiche le nom de chaque élève avec celui de son professeur principal (teacher). La table classes relie le code d’une classe à son professeur.', 'JOIN classes ON students.class = classes.code met chaque élève en face de la classe qui a le même code.'],
};

/** The parts of the syllabus named on the tasks and in the list for a new one. */
export const CODE_TOPICS_FR: Record<string, string> = {
  'Input and output': 'Entrée et sortie',
  'Variables and arithmetic': 'Variables et calculs',
  Selection: 'Conditions',
  Iteration: 'Boucles',
  Strings: 'Textes',
  Lists: 'Listes',
  Arrays: 'Tableaux',
  'Lists and arrays': 'Listes et tableaux',
  Algorithms: 'Algorithmes',
  'Selection and iteration': 'Conditions et boucles',
};

/** What a test is called when it is not a piece of code. */
export const TEST_LABELS_FR: Record<string, string> = {
  'name Amina': 'nom : Amina',
  'name Joe': 'nom : Joe',
  'the class list': 'la liste de la classe',
  'another class list': 'une autre liste',
  'the data': 'les données',
  'a run': 'un essai',
};

export const EXAMPLES_FR: Record<string, readonly [title: string, about: string]> = {
  'py-hello': ['Bonjour, Python', 'Affiche un message et utilise une variable.'],
  'py-input': ['Poser une question', 'Lis ce que l’on tape avec input().'],
  'py-loop': ['Répéter avec une boucle', 'Utilise for et if pour vérifier une liste de notes.'],
  'py-function': ['Écrire une fonction', 'Range du code dans une fonction pour le réutiliser.'],
  'py-search': ['Recherche dichotomique', 'Le grand classique des examens, pas à pas.'],
  'js-hello': ['Bonjour, JavaScript', 'Affiche un message et utilise une variable.'],
  'js-loop': ['Répéter avec une boucle', 'Utilise for et if pour vérifier une liste de notes.'],
  'js-function': ['Écrire une fonction', 'Range du code dans une fonction pour le réutiliser.'],
  'web-hello': ['Ma première page web', 'Un titre, du texte et un peu de style.'],
  'web-counter': ['Un bouton qui compte', 'JavaScript change la page quand tu touches.'],
  'c-hello': ['Bonjour, C', 'Affiche un message et fais un calcul.'],
  'c-input': ['Demander des nombres', 'Lis deux nombres avec scanf et additionne-les.'],
  'c-loop': ['Répéter avec une boucle', 'Utilise for et if pour vérifier une liste de notes.'],
  'c-function': ['Écrire une fonction', 'Range du code dans une fonction pour le réutiliser.'],
  'cpp-hello': ['Bonjour, C++', 'Affiche un message et fais un calcul.'],
  'cpp-input': ['Demander des nombres', 'Lis deux nombres avec cin et additionne-les.'],
  'cpp-loop': ['Répéter avec une boucle', 'Utilise for et if pour vérifier une liste de notes.'],
  'cpp-array': ['Ranger et afficher des valeurs', 'Remplis un tableau avec une boucle, puis affiche-le.'],
  'cpp-function': ['Trouver le plus grand', 'Une fonction qui cherche dans un tableau.'],
  'sql-select': ['Ta première table', 'Crée une table, ajoute des lignes et pose une question avec SELECT.'],
  'sql-aggregate': ['Compter, moyenner, grouper', 'Résume une table avec COUNT, AVG et GROUP BY.'],
  'sql-join': ['Relier deux tables', 'Rassemble les données de deux tables avec JOIN.'],
};

/** Why each "What does it print?" answer is right. */
export const PREDICT_FR: Record<string, string> = {
  'py-sum-loop': 'range(1, 4) donne 1, 2, 3 (la fin n’est pas comprise). 1 + 2 + 3 = 6.',
  'py-slice': '[0:3] prend les lettres aux positions 0, 1 et 2, et s’arrête avant 3.',
  'py-list-index': 'marks[1] est le deuxième élément, 55 (on compte à partir de 0). len(marks) vaut 3. 55 + 3 = 58.',
  'py-while': 'n vaut 1, 2, 4, 8, 16, 32. À 32, le test n < 20 est faux : la boucle s’arrête et 32 s’affiche.',
  'py-elif': '55 n’atteint pas 70, donc le premier test est faux. 55 dépasse 50, donc "B" s’affiche et le reste est sauté.',
  'py-end': 'i vaut 0, 1, 2. Doublés, cela donne 0, 2, 4, sur une seule ligne car end=" " remplace le retour à la ligne.',
  'py-count': 'upper() donne "BOSH PLUS", qui contient deux S (BoSh et PluS).',
  'py-default': 'f(3) utilise y = 2 par défaut, donc 3 ** 2 = 9. f(2, 3), c’est 2 ** 3 = 8.',
  'py-append': 'Seuls les nombres impairs 1, 3, 5 sont gardés, et chacun est mis au carré : 1, 9, 25.',
  'js-sum-loop': 'i vaut 1, 2 puis 3 (la boucle tourne tant que i <= 3). 1 + 2 + 3 = 6.',
  'js-slice': 'slice(0, 4) prend les lettres aux positions 0 à 3 et s’arrête avant 4.',
  'js-sort': 'sort() range les nombres : 1, 2, 3. join("-") met un tiret entre eux.',
  'js-typeof': 'typeof "5" est le texte "string". Ajouter 5 à un texte les colle : "string5".',
  'js-coerce': '* change "5" en nombre, donc "5" * 2 vaut 10. + avec un texte colle, donc "5" + 2 donne "52".',
  'js-while': 'n vaut 10, 6, 2. À 2, le test n > 3 est faux, donc 2 s’affiche.',
  'js-object': 'user.marks[1] vaut 80 (le deuxième élément) et user.marks.length vaut 2. 80 - 2 = 78.',
  'cpp-compound': 'x commence à 7, += 3 le fait passer à 10, et 10 * 2 = 20.',
  'cpp-squares': 'i vaut 1, 2, 3 et chacun est mis au carré : 1, 4, 9.',
  'cpp-divide': 'Avec des entiers, 17 / 5 vaut 3 (sans décimales) et 17 % 5 est le reste, 2.',
  'cpp-char': "Les lettres sont rangées comme des nombres, donc 'A' + 2 est la lettre deux places plus loin. A, B, C : 'C'.",
};

/** What C++ cannot do here, by the name of the feature. */
export const CPP_LIMITS_FR: Record<string, string> = {
  new: 'new ne peut pas s’utiliser ainsi ici. new int[n]; et new int(5); sont compris quand ils forment toute l’instruction. Sinon, déclare un tableau, par exemple int arr[5];',
  delete: 'delete ne peut pas s’utiliser ainsi ici. delete nom; et delete[] nom; sont compris quand ils forment toute l’instruction.',
  nullptr: 'On ne peut pas comparer un pointeur nul ici. nullptr est compris dans p = nullptr; et int* p = nullptr; mais pas dans un test comme if (p == nullptr).',
  NULL: 'On ne peut pas comparer un pointeur nul ici. NULL est compris dans p = NULL; et int* p = NULL; mais pas dans un test comme if (p == NULL).',
  class: 'Les classes ne sont pas encore disponibles ici. Essaie la même idée avec des variables, des tableaux et des fonctions.',
  template: 'Les templates ne sont pas encore disponibles ici.',
  'std::': 'Écris directement cout et cin après using namespace std; (le préfixe std:: n’est pas lu ici).',
  auto: 'auto n’est pas disponible ici. Écris le type en entier, par exemple int ou double.',
};

/** The keys above the keyboard, as a screen reader says them. */
export const KEYS_FR: Record<string, string> = {
  Indent: 'un décalage',
  Parentheses: 'des parenthèses',
  'Square brackets': 'des crochets',
  'Curly braces': 'des accolades',
  'Double quotes': 'des guillemets',
  'Single quotes': 'des apostrophes',
  'Less than': 'inférieur à',
  'Greater than': 'supérieur à',
  'Closing tag': 'une balise fermante',
  Equals: 'égal',
  Colon: 'deux-points',
  Semicolon: 'un point-virgule',
  Hash: 'un dièse',
  Dot: 'un point',
  Comment: 'un commentaire',
  Comma: 'une virgule',
  Star: 'une étoile',
  Percent: 'pour cent',
  'Output arrows': 'les flèches de sortie',
  'Input arrows': 'les flèches d’entrée',
  'Address of': 'l’adresse de',
};
