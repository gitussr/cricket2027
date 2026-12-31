// Teams, players, shirt numbers and deliveries.
// Squads: recent real XIs, checked against Wikipedia's squad lists on 31 December 2026.
// Order = batting order. Each entry is name|shirt number|role, where role is
// w = keeper, f = fast, m = medium, s = spin, empty = does not bowl.
const list = (s) => s.trim().split(/\s*,\s*/).map((p) => { const [name, num, role = ''] = p.split('|'); return { name, num, role }; });

// What goes on the back of the shirt when it is not simply the last name.
const SHIRT = { 'Babar Azam': 'Babar', 'Kuldeep Yadav': 'Kuldeep', 'Arshdeep Singh': 'Arshdeep', 'Litton Das': 'Litton', 'Jaker Ali': 'Jaker', 'Yasir Ali': 'Yasir', 'Taskin Ahmed': 'Taskin', 'Abrar Ahmed': 'Abrar', 'Naseem Shah': 'Naseem', 'Shaheen Shah Afridi': 'Shaheen', 'Shadab Khan': 'Shadab', 'Sajid Khan': 'Sajid', 'Imam-ul-Haq': 'Imam', 'Rishad Hossain': 'Rishad', 'Ebadot Hossain': 'Ebadot', 'Mushfiqur Rahim': 'Mushfiqur', 'Mustafizur Rahman': 'Mustafizur', 'Shoriful Islam': 'Shoriful', 'Taijul Islam': 'Taijul', 'Mominul Haque': 'Mominul', 'Tanzid Hasan Tamim': 'Tanzid', 'Nitish Kumar Reddy': 'Nitish', 'Rahmat Shah': 'Rahmat', 'Noor Ahmad': 'Noor', 'Ziaur Rahman': 'Ziaur', 'Qais Ahmad': 'Qais', 'Rashid Khan': 'Rashid', 'Aasif Sheikh': 'Aasif', 'Aarif Sheikh': 'Aarif', 'Karan KC': 'Karan KC', 'Sohaib Khan': 'Sohaib', 'Haider Ali': 'Haider', 'Mayank Kumar': 'Mayank' };
export const surname = (n) => SHIRT[n] || n.match(/(?:\b(?:de|da|van|der) )*\S+$/i)[0];
const shorten = (n) => { const s = surname(n); return n.endsWith(s) && n !== s ? `${n.slice(0, -s.length).trim().split(' ').map((x) => (x.length < 3 && x === x.toUpperCase() ? x : x[0])).join(' ')} ${s}` : s; };

// rating: overall strength, used for both sides' batting, bowling and catching.
// looks: which of the six face models each player uses. style: shirt pattern.
export const TEAMS = [
  { id: 'IND', name: 'India', sponsor: 'howdy', shirt: '#1f6fd6', trim: '#ff9a3d', rating: 1, style: 0,
    white: list('Rohit Sharma|45, Shubman Gill|77, Virat Kohli|18, Shreyas Iyer|96, KL Rahul|1|w, Nitish Kumar Reddy|88|m, Ravindra Jadeja|8|s, Kuldeep Yadav|23|s, Arshdeep Singh|2|f, Mohammed Siraj|73|f, Jasprit Bumrah|93|f'), whiteLooks: 'efefeefeeee',
    test: list('Yashasvi Jaiswal|64, KL Rahul|1, Devdutt Padikkal|37, Shubman Gill|77, Rishabh Pant|17|w, Ravindra Jadeja|8|s, Washington Sundar|5|s, Nitish Kumar Reddy|88|m, Kuldeep Yadav|23|s, Mohammed Siraj|73|f, Jasprit Bumrah|93|f'), testLooks: 'eeffefeeeee' },
  { id: 'AUS', name: 'Australia', shirt: '#f2c21a', trim: '#0c6b3f', rating: 1, style: 1,
    white: list('Travis Head|62, Mitchell Marsh|8, Matt Renshaw|7, Cameron Green|42|m, Josh Inglis|48|w, Alex Carey|4, Cooper Connolly|9|s, Pat Cummins|30|f, Mitchell Starc|56|f, Adam Zampa|88|s, Josh Hazlewood|38|f'), whiteLooks: 'abfbaafbabf',
    test: list('Jake Weatherald|66, Travis Head|62, Matt Renshaw|7, Steve Smith|49, Cameron Green|42|m, Josh Inglis|48, Alex Carey|4|w, Pat Cummins|30|f, Mitchell Starc|56|f, Todd Murphy|36|s, Josh Hazlewood|38|f'), testLooks: 'fafbbaabaaf' },
  { id: 'ENG', name: 'England', shirt: '#c8263c', trim: '#14264f', rating: 0.96, style: 3,
    white: list('Ben Duckett|17, Tom Banton|98, Joe Root|66, Harry Brook|88, Jordan Cox|93|w, Will Jacks|85|s, Sam Curran|58|m, Jamie Overton|75|f, Gus Atkinson|37|f, Jofra Archer|22|f, Adil Rashid|95|s'), whiteLooks: 'abbafabface',
    test: list('Ben Duckett|17, Emilio Gay|52, Jacob Bethell|82|s, Joe Root|66, Harry Brook|88, Dan Lawrence|28|s, Jamie Smith|39|w, Gus Atkinson|37|f, Jofra Archer|22|f, Ollie Robinson|1|m, Josh Tongue|56|f'), testLooks: 'acbbafaacbf' },
  { id: 'PAK', name: 'Pakistan', banned: true, shirt: '#0f7a4a', trim: '#e9e4c8', rating: 0.9, style: 2,
    white: list('Sahibzada Farhan|51, Saim Ayub|63|s, Babar Azam|56, Fakhar Zaman|39, Mohammad Rizwan|16|w, Salman Ali Agha|67|s, Shadab Khan|7|s, Shaheen Shah Afridi|10|f, Naseem Shah|71|f, Haris Rauf|97|f, Abrar Ahmed|40|s'), whiteLooks: 'eefeefeffee',
    test: list('Imam-ul-Haq|26, Abdullah Shafique|57, Shan Masood|94, Babar Azam|56, Saud Shakeel|59, Mohammad Rizwan|16|w, Salman Ali Agha|67|s, Aamir Jamal|65|m, Sajid Khan|68|s, Khurram Shahzad|49|m, Razaullah Mashwani|6|f'), testLooks: 'feefeefeeef' },
  { id: 'SA', name: 'South Africa', shirt: '#157a55', trim: '#ffc83d', rating: 0.97, style: 3,
    white: list('Quinton de Kock|12|w, Ryan Rickelton|44, Temba Bavuma|11, Aiden Markram|4|s, Tristan Stubbs|30, David Miller|10, Marco Jansen|70|f, Corbin Bosch|37|m, Keshav Maharaj|16|s, Anrich Nortje|20|f, Lungi Ngidi|22|f'), whiteLooks: 'abcfbafbeac',
    test: list('Aiden Markram|4|s, Ryan Rickelton|44, Tony de Zorzi|33, Temba Bavuma|11, Matthew Breetzke|35, Kyle Verreynne|97|w, Wiaan Mulder|24|m, Marco Jansen|70|f, Simon Harmer|47|s, Keshav Maharaj|16|s, Kagiso Rabada|25|f'), testLooks: 'fbfcabafbec' },
  { id: 'NZ', name: 'New Zealand', shirt: '#2b2f36', trim: '#c9d3da', rating: 0.95, style: 0,
    white: list('Will Young|32, Devon Conway|88, Rachin Ravindra|8|s, Daryl Mitchell|75, Tom Latham|48|w, Glenn Phillips|23|s, Mitchell Santner|74|s, Nathan Smith|10|m, Matt Henry|21|f, Kyle Jamieson|12|f, Jacob Duffy|27|f'), whiteLooks: 'baeabfbafab',
    test: list('Tom Latham|48, Devon Conway|88, Henry Nicholls|86, Rachin Ravindra|8|s, Daryl Mitchell|75, Tom Blundell|66|w, Glenn Phillips|23|s, Mitchell Santner|74|s, Matt Henry|21|f, Kyle Jamieson|12|f, Will O\'Rourke|2|f'), testLooks: 'baeeabfbafa' },
  { id: 'WI', name: 'West Indies', shirt: '#8a1538', trim: '#f6c343', rating: 0.86, style: 1,
    white: list('Brandon King|53, John Campbell|32, Keacy Carty|96, Shai Hope|4|w, Sherfane Rutherford|50, Roston Chase|10|s, Justin Greaves|66|m, Matthew Forde|5|m, Gudakesh Motie|64|s, Alzarri Joseph|8|f, Jayden Seales|33|f'), whiteLooks: 'cccccccccec',
    test: list('Tagenarine Chanderpaul|30, John Campbell|32, Brandon King|53, Kavem Hodge|22, Shai Hope|4|w, Roston Chase|10|s, Justin Greaves|66|m, Kemar Roach|24|m, Jomel Warrican|65|s, Jayden Seales|33|f, Shamar Joseph|70|f'), testLooks: 'ecccccccccc' },
  { id: 'SL', name: 'Sri Lanka', shirt: '#1a3f9c', trim: '#ffb81c', rating: 0.88, style: 2,
    white: list('Pathum Nissanka|18, Avishka Fernando|28, Kusal Mendis|13|w, Kamindu Mendis|21|s, Janith Liyanage|95, Dasun Shanaka|7|m, Wanindu Hasaranga|49|s, Dunith Wellalage|9|s, Maheesh Theekshana|61|s, Dushmantha Chameera|5|f, Asitha Fernando|78|f'), whiteLooks: 'eecefeceeee',
    test: list('Pathum Nissanka|18, Lahiru Udara|32, Dinesh Chandimal|56, Kamindu Mendis|21|s, Kusal Mendis|13|w, Dhananjaya de Silva|75|s, Sonal Dinusha|44|s, Milan Rathnayake|37|m, Prabath Jayasuriya|77|s, Asitha Fernando|78|f, Lahiru Kumara|8|f'), testLooks: 'eceefeceeec' },
  { id: 'BAN', name: 'Bangladesh', banned: true, shirt: '#0b5d3b', trim: '#e2243b', rating: 0.45, style: 0,
    white: list('Tanzid Hasan Tamim|31, Najmul Hossain Shanto|99, Litton Das|16|w, Towhid Hridoy|77, Yasir Ali|26, Jaker Ali|51, Mehidy Hasan Miraz|53|s, Rishad Hossain|22|s, Shoriful Islam|47|f, Taskin Ahmed|3|f, Mustafizur Rahman|90|m'), whiteLooks: 'eefeeeeefee',
    test: list('Tanzid Hasan Tamim|31, Najmul Hossain Shanto|99, Mominul Haque|7, Mushfiqur Rahim|15, Towhid Hridoy|77, Litton Das|16|w, Mehidy Hasan Miraz|53|s, Taijul Islam|12|s, Hasan Mahmud|91|m, Taskin Ahmed|3|f, Ebadot Hossain|58|f'), testLooks: 'eeeeefeeeee' },
  { id: 'AFG', name: 'Afghanistan', shirt: '#2a5fd0', trim: '#e02634', rating: 0.85, style: 3,
    white: list('Rahmanullah Gurbaz|21|w, Ibrahim Zadran|18, Sediqullah Atal|26, Rahmat Shah|8, Hashmatullah Shahidi|50, Azmatullah Omarzai|9|m, Mohammad Nabi|7|s, Rashid Khan|19|s, Noor Ahmad|15|s, Ziaur Rahman|65|f, Fazalhaq Farooqi|5|f'), whiteLooks: 'fefeefefeef',
    test: list('Abdul Malik|20, Rahmanullah Gurbaz|21, Sediqullah Atal|26, Rahmat Shah|8, Hashmatullah Shahidi|50, Afsar Zazai|40|w, Azmatullah Omarzai|9|m, Nangialai Kharoti|12|s, Qais Ahmad|32|s, Ziaur Rahman|65|f, Bilal Sami|68|f'), testLooks: 'effeefeefef' },
  // Nepal and the UAE do not play Tests in real life; here they field the same eleven in whites.
  { id: 'NEP', name: 'Nepal', shirt: '#d3233c', trim: '#1c3f9e', rating: 0.68, style: 1,
    white: list('Kushal Bhurtel|14, Aasif Sheikh|9|w, Rohit Paudel|17|s, Dipendra Singh Airee|45|s, Aarif Sheikh|24, Sundeep Jora|21, Gulshan Jha|15|m, Karan KC|33|m, Sompal Kami|10|f, Nandan Yadav|22|f, Sandeep Lamichhane|25|s'), whiteLooks: 'efeefeefeee',
    test: list('Kushal Bhurtel|14, Aasif Sheikh|9|w, Rohit Paudel|17|s, Dipendra Singh Airee|45|s, Aarif Sheikh|24, Sundeep Jora|21, Gulshan Jha|15|m, Karan KC|33|m, Sompal Kami|10|f, Nandan Yadav|22|f, Sandeep Lamichhane|25|s'), testLooks: 'efeefeefeee' },
  { id: 'UAE', name: 'UAE', shirt: '#79b2d6', trim: '#b8122c', rating: 0.66, style: 2,
    white: list('Muhammad Waseem|10, Alishan Sharafu|7, Aryansh Sharma|3|w, Sohaib Khan|45, Mayank Kumar|21, Harshit Kaushik|19|s, Dhruv Parashar|20|s, Haider Ali|94|s, Junaid Siddique|92|m, Muhammad Rohid|56|f, Muhammad Jawadullah|6|f'), whiteLooks: 'efefeeefeef',
    test: list('Muhammad Waseem|10, Alishan Sharafu|7, Aryansh Sharma|3|w, Sohaib Khan|45, Mayank Kumar|21, Harshit Kaushik|19|s, Dhruv Parashar|20|s, Haider Ali|94|s, Junaid Siddique|92|m, Muhammad Rohid|56|f, Muhammad Jawadullah|6|f'), testLooks: 'efefeeefeef' },
];

// Players with tattooed arms.
const TATTOOS = ['Virat Kohli'];
const WHITES = '#f1eee2';

// The eleven a team picks for a format, with everything the match needs to know about them.
// Part of the game's own story: a banned team can be looked at in the menu but not played.
// Remove `banned: true` from a team to let it back in.
export const banNotice = (team) => (team.banned ? `ICC banned ${team.name}` : '');

export function pickSide(team, isTest) {
  const xi = isTest ? team.test : team.white, looks = isTest ? team.testLooks : team.whiteLooks;
  return {
    id: team.id, name: team.name, shirt: team.shirt, trim: team.trim, rating: team.rating, sponsor: team.sponsor || '', isTest,
    kit: { shirt: isTest ? WHITES : team.shirt, trim: team.trim, cap: isTest ? team.shirt : team.trim, style: isTest ? 9 : team.style },
    players: xi.map((p) => p.name), short: xi.map((p) => shorten(p.name)), back: xi.map((p) => surname(p.name)), nums: xi.map((p) => p.num),
    looks: [...looks], tattoo: xi.map((p) => TATTOOS.includes(p.name)),
    keeper: xi.findIndex((p) => p.role === 'w'),
    bowlers: xi.flatMap((p, i) => (p.role && p.role !== 'w' ? [{ i, style: { f: 'fast', m: 'medium', s: 'spin' }[p.role] }] : [])),
  };
}

export const DELIVERIES = {
  fast: [
    { id: 'stock', name: 'Stock ball', kph: 142, swing: 0, turn: 0 },
    { id: 'out', name: 'Outswinger', kph: 137, swing: 1.9, turn: 0.35 },
    { id: 'in', name: 'Inswinger', kph: 137, swing: -1.9, turn: -0.35 },
    { id: 'slow', name: 'Slower ball', kph: 108, swing: 0, turn: 0 },
  ],
  medium: [
    { id: 'stock', name: 'Seam up', kph: 128, swing: 0, turn: 0 },
    { id: 'legc', name: 'Leg cutter', kph: 118, swing: 0, turn: 1.1 },
    { id: 'offc', name: 'Off cutter', kph: 118, swing: 0, turn: -1.1 },
    { id: 'slow', name: 'Slower ball', kph: 100, swing: 0, turn: 0 },
  ],
  spin: [
    { id: 'leg', name: 'Leg break', kph: 84, swing: -0.7, turn: 1.7 },
    { id: 'goog', name: 'Googly', kph: 82, swing: 0.5, turn: -1.5 },
    { id: 'top', name: 'Top spinner', kph: 88, swing: 0, turn: 0, kick: 0.25 },
    { id: 'slide', name: 'Slider', kph: 97, swing: 0, turn: 0.3 },
  ],
};

export const batSkill = (i, rating = 1) => Math.max(0.2, (0.95 - i * 0.065) * (0.55 + 0.45 * rating));
