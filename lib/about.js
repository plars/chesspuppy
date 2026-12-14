// Short background on each opening family (keyed by d.groupOf name, checked by tests/about.test.mjs).
// Lead with the goal and the kind of game it gives, so a player can tell at a glance whether it suits
// them; the moves come after. Rare and joke openings say so plainly.
export const ABOUT = {
  // ---------- A: flank openings and 1.d4 sidelines ----------
  "English Opening":
    "For players who prefer flexible, maneuvering games to early tactics. White controls d5 from the side with 1.c4 "
    + "instead of occupying the center, and can steer toward many structures, including a reversed Sicilian after 1…e5. "
    + "Usually a fianchetto (g3, Bg2) and slow queenside pressure.",
  "Dutch Defense":
    "For Black players who want an unbalanced fight and kingside attacking chances against 1.d4. 1…f5 grabs control of "
    + "e4 at once, at the cost of loosening Black's own king. The main setups are the Stonewall (pawns on c6, d5, e6, f5), "
    + "the Leningrad (with …g6 and …Bg7) and the Classical.",
  "Indian Defense":
    "The flexible answer to 1.d4: Black develops the knight first and keeps the choice of pawn structure open. 1…Nf6 "
    + "stops e4 for now and waits to see White's setup before committing. This family holds the lines that aren't "
    + "covered by named defenses like the King's Indian or Nimzo-Indian.",
  "Queen's Pawn Game":
    "For White players who like a solid center and steady development. 1.d4 is protected by the queen from the start, "
    + "so play tends to be slower and more strategic than after 1.e4. This family holds the 1.d4 lines without an early "
    + "c4 and Black's less common replies.",
  "Benoni Defense":
    "For Black players who want dynamic, unbalanced positions and will accept less space for active pieces. Black "
    + "answers 1.d4 with …c5; White pushes d5 and gets a central pawn majority, Black gets a queenside majority and, in "
    + "the Modern Benoni, a strong bishop on g7. Sharp and double-edged.",
  "Zukertort Opening":
    "For White players who want to keep their options open. 1.Nf3 develops a piece and controls e5 and d4 without "
    + "committing the pawns, so it can transpose into 1.d4 openings, the English or the Réti. Good for sidestepping an "
    + "opponent's preparation.",
  "Van Geet Opening":
    "An offbeat first move for players who like to surprise. 1.Nc3 develops a knight and supports e4 and d5, but blocks "
    + "the c-pawn. It often transposes into the Vienna or other 1.e4 lines; little theory.",
  "Bird Opening":
    "For White players who like kingside attacks: a Dutch Defense with colors reversed and an extra move. 1.f4 controls "
    + "e5 and is often followed by b3 and Bb2. It loosens White's king a little; the sharp reply 1…e5 (From's Gambit) is "
    + "worth knowing.",
  "Polish Opening":
    "An offbeat, queenside-minded opening for players who like to avoid main lines. 1.b4 (the Sokolsky) gains space and "
    + "prepares Bb2 along the long diagonal. The b4 pawn can become a target, so it suits players happy to improvise.",
  "Benko Gambit":
    "For Black players who prefer lasting pressure to material. Black gives up a queenside pawn for open a- and b-files "
    + "and a fianchettoed bishop on the long diagonal; the pressure often lasts into the endgame. A respected gambit "
    + "with clear, repeatable plans.",
  "Grob Opening":
    "A provocative, offbeat opening for players who want tricky, unfamiliar positions. 1.g4 prepares Bg2 to pressure "
    + "b7 along the long diagonal, but it seriously weakens White's kingside. Mostly a surprise weapon in fast games.",
  "Hungarian Opening":
    "A flexible, hypermodern start for White. 1.g3 prepares Bg2 to control the long diagonal and can transpose into "
    + "the English, the Réti or a King's Indian Attack. Quiet and strategic.",
  "Réti Opening":
    "For White players who like hypermodern ideas: attack the center from the sides instead of occupying it. After "
    + "1.Nf3 d5 2.c4, White pressures Black's d5 pawn and usually fianchettos. Flexible and strategic, with little "
    + "forcing theory.",
  "Englund Gambit":
    "A risky surprise weapon against 1.d4, mainly for fast games. Black gives up the e-pawn after 1…e5 2.dxe5 hoping "
    + "for traps, the best known with …Qe7 and …Qb4+ hitting b2. Against careful play Black is simply worse.",
  "King's Indian Attack":
    "For White players who want one setup with little theory and a kingside attack. White plays Nf3, g3, Bg2, O-O, d3, "
    + "Nbd2 and e4, a King's Indian Defense with an extra move, then often pushes e5 and goes for the king. Popular "
    + "against the French and the Sicilian.",
  "Nimzo-Larsen Attack":
    "For White players who like flexible flank openings. 1.b3 prepares Bb2 to aim at the center and Black's kingside "
    + "along the long diagonal. Offbeat but sound, with little theory to learn.",
  "Old Indian Defense":
    "For Black players who want a solid, compact position and don't mind less space. Black plays …d6, …Nf6 and …e5 "
    + "like a King's Indian, but develops the bishop to e7 instead of fianchettoing. Sturdy and less theoretical, if a "
    + "little passive.",
  "Trompowsky Attack":
    "For White players who want to avoid heavy theory after 1.d4 Nf6. 2.Bg5 threatens to take on f6 and double Black's "
    + "pawns, forcing Black to decide early. Practical and direct, with original positions.",
  "Kádas Opening":
    "An offbeat, mostly unsound first move. 1.h4 does little for development or the center and weakens White's "
    + "kingside. Played for surprise or fun; Black does well by simply taking the center.",
  "Ware Opening":
    "One of the least useful first moves: 1.a4 helps neither development nor the center. Sometimes the rook comes out "
    + "via a3, which is rarely good. A curiosity rather than a serious choice.",
  "English Defense":
    "For Black players who like provocative, hypermodern play against 1.d4 and c4. Black plays …e6 and …b6 and puts "
    + "the bishop on b7 to pressure e4, letting White build a big center to attack later. Sharp and unusual, with lines "
    + "like the Hartlaub Gambit.",
  "Torre Attack":
    "For White players who want a simple system against 1…Nf6. White develops with Nf3, Bg5, e3, Nbd2 and c3, pinning "
    + "the knight and aiming for e4. Solid, with little theory.",
  "Barnes Opening":
    "Widely considered one of the worst first moves: 1.f3 takes the knight's best square and weakens White's king. "
    + "Careless play leads to Fool's Mate (1.f3 e5 2.g4 Qh4#). A joke or a surprise, not a serious opening.",
  "Van't Kruijs Opening":
    "A modest first move for players who want to avoid theory. 1.e3 opens lines for the bishop and queen but takes "
    + "less of the center than 1.e4. Often transposes into other openings, such as a Bird after f4.",
  "London System":
    "For players who want one setup to play against almost anything, with little theory to memorize. White aims for a "
    + "safe, solid position first and a slow kingside attack later, not an early fight for an advantage. The pieces go "
    + "to the same squares nearly every game: d4, Bf4, e3, Nf3, c3 and Nbd2.",
  "Mieses Opening":
    "A quiet, flexible start for White players who want to avoid theory. 1.d3 opens the bishop and keeps a modest "
    + "center, often heading for a reversed Pirc or King's Indian setup. Sound but passive.",
  "Mikenas Defense":
    "An offbeat answer to 1.d4 for players who want to steer the game early. Black plays …Nc6 and aims for …e5 or …d5; "
    + "White can gain time by pushing d5 to chase the knight. Little theory.",
  "Sodium Attack":
    "A rare, odd first move: 1.Na3 puts the knight on the edge, heading for c4 or c2. It rarely leads anywhere special; "
    + "mostly for surprise or fun.",
  "Amar Opening":
    "A rare, offbeat start: 1.Nh3 puts the knight on the edge, sometimes followed by g3 and f4 in the Paris Gambit. "
    + "Mostly a surprise weapon; it lets Black take the center freely.",
  "Colle System":
    "For White players who want one easy setup against 1.d4 replies. White builds with d4, e3, Nf3, Bd3, c3 and Nbd2, "
    + "then breaks with e4 and aims at Black's king. The lines here are Black's sharp counters with …g6, …c5 and an "
    + "early …Qa5+.",
  "Anderssen's Opening":
    "A waiting first move: 1.a3 stops …Bb4 and lets White play Black's openings with an extra move. Rare and mostly "
    + "harmless; Black can take the center freely.",
  "Clemenz Opening":
    "A rare, mostly harmless first move: 1.h3 does nothing for the center or development. Black can take the center "
    + "freely.",
  "Formation":
    "Less an opening than a joke setup: White pushes nearly every pawn one square and develops almost nothing. Black "
    + "gets a strong center for free; mainly a reminder of what not to do.",
  "Horwitz Defense":
    "A flexible answer to 1.d4: 1…e6 keeps the choice between the French (if White plays e4), the Queen's Gambit "
    + "Declined, the Dutch and others. Mostly a way to transpose on Black's terms.",
  "Kangaroo Defense":
    "An offbeat line for Black: after 1.d4 e6 2.c4, Black checks with …Bb4+ to disturb White's development or trade "
    + "the bishop. Often transposes to the Bogo-Indian or Nimzo-Indian; solid, with little theory.",
  "Marienbad System":
    "A Black setup against White's kingside fianchetto: …b6, …Bb7 and …c5 fight for the long diagonal and the center "
    + "from the side. Close to a Queen's Indian; solid and flexible.",
  "Mexican Defense":
    "An offbeat answer to 1.d4 Nf6 2.c4: Black develops the other knight to c6 (also called the Black Knights' Tango), "
    + "aiming for quick piece play and …e5. Lively and little known.",
  "Polish Defense":
    "An offbeat, provocative answer to 1.d4: Black plays …b5 to gain queenside space and fianchetto on b7. White takes "
    + "the center freely and the b5 pawn can be a target. For players who like unusual positions.",
  "Slav Indian":
    "A solid, flexible setup for Black: after 1.d4 Nf6 2.c4, …c6 keeps the choice of …d5 (a Slav) or other structures. "
    + "Often transposes into the Slav; quiet and sound.",
  "Zukertort Defense":
    "Offbeat Black setups against 1.Nf3 that start with a knight on the edge (…Nh6 or …Na6). Rare and mostly for "
    + "surprise.",
  "Amsterdam Attack":
    "A rare, quiet White setup with e3, c4, Nc3 and b3 against Black's classical center. More curiosity than system; it "
    + "plays like an English with a modest pawn on e3.",
  "Australian Defense":
    "A rare answer to 1.d4: 1…Na6 puts the knight on the edge, heading for c7 or b4. Mostly a surprise; White can take "
    + "the center freely.",
  "Basque Opening":
    "A rare White setup after 1.d4 Nf6: 2.b3 prepares Bb2 to aim along the long diagonal. Quiet and offbeat.",
  "Canard Opening":
    "A rare, aggressive try after 1.d4 Nf6: 2.f4 aims for a Stonewall-like grip on e5. It weakens White's kingside; "
    + "mostly a surprise weapon.",
  "Creepy Crawly Formation":
    "A deliberately slow White setup with h3 and a3 that lets Black take the center, hoping to counterattack later. A "
    + "novelty for fast games; Black gets easy, good play.",
  "Döry Defense":
    "An offbeat answer to 1.d4 Nf6 2.Nf3: Black jumps …Ne4 at once to disturb White's development. Rare; the knight can "
    + "become a target.",
  "East Indian Defense":
    "A kingside fianchetto for Black (…Nf6 and …g6) before White has played c4. It keeps the King's Indian and "
    + "Grünfeld in reserve and often transposes into them.",
  "English Orangutan":
    "An offbeat English line: after 1.c4 Nf6, White plays 2.b4, grabbing queenside space and preparing Bb2. "
    + "Unbalanced and rare, for players who like surprises.",
  "Global Opening":
    "A slow, joke-like start with h3 and a3 that hands Black the center. Rarely played; Black develops easily.",
  "Lasker Simul Special":
    "A provocative Black reply to 1.g3: 1…h5 aims to push …h4 against White's fianchetto. A curiosity, rarely played "
    + "seriously.",
  "Montevideo Defense":
    "An offbeat line where Black's knight goes to c6, is chased by d5 and retreats to b8, handing White time. A "
    + "curiosity rather than a serious defense.",
  "Paleface Attack":
    "A rare White try after 1.d4 Nf6: 2.f3 prepares e4 for a big pawn center, in the spirit of the Blackmar-Diemer, but "
    + "takes the knight's best square. Offbeat.",
  "Pseudo Queen's Indian Defense":
    "A Queen's Indian setup for Black (…b6 and …Bb7) against 1.d4 and 2.Nf3, before White has played c4. Solid and "
    + "flexible; Black fights for e4 from the side.",
  "Queen's Indian Accelerated":
    "Black plays …b6 straight after 1.d4 Nf6 2.c4, heading for a Queen's Indian with …Bb7 but skipping …e6. It lets "
    + "White play Nc3 and e4 early, so it's riskier than the main line.",
  "Robatsch Defense":
    "A Modern Defense line: Black plays …g6, …Bg7 and …d6, lets White build a big center and attacks it, here with an "
    + "early …Bg4. Hypermodern and flexible.",
  "Saragossa Opening":
    "A modest first move: 1.c3 prepares d4 but does little else. Rare; often transposes into quiet d4 setups.",
  "Valencia Opening":
    "A quiet, offbeat White setup with d3 and Nd2 against 1…e5, like a Philidor Defense with colors reversed. Rare.",
  "Vulture Defense":
    "An offbeat, Benoni-style try for Black: after 1.d4 Nf6 2.c4 c5 3.d5, the knight jumps to e4 to harass White. Rare "
    + "and risky; the knight can be driven back.",
  "Wade Defense":
    "A flexible Black setup with …d6 and an early …Bg4 against 1.d4 and Nf3, pinning the knight and fighting for e5. "
    + "Offbeat but sound enough for club play.",
  "Yusupov-Rubinstein System":
    "A solid, quiet White system after 1.d4 Nf6 2.Nf3 e6: White plays e3 and Bd3, often with b3 and Bb2. Safe, with a "
    + "slow buildup and later kingside pressure.",
  "Zaire Defense":
    "A curiosity: Black's knights go out and come straight back home, handing White a big lead in development. Not a "
    + "serious opening.",

  // ---------- B: semi-open games ----------
  "Sicilian Defense":
    "For Black players who want to fight for a win, not just equalize. The game turns unbalanced from the start: Black "
    + "usually gets an extra central pawn and play on the queenside, White gets faster development and attacks the "
    + "king. Black answers 1.e4 with …c5 and trades it for White's d-pawn. Sharp and heavily studied, so it rewards "
    + "preparation.",
  "Caro-Kann Defense":
    "For Black players who want a solid, safe position with few weaknesses and are happy to win slowly in the endgame. "
    + "Black gives up a little space in return. …c6 supports …d5, so the center pawn is well protected, and the "
    + "light-squared bishop can come out before …e6 shuts it in.",
  "Alekhine Defense":
    "For Black players who like provocative, hypermodern play. 1…Nf6 invites White to chase the knight with pawns and "
    + "build a big center, which Black then undermines. Unusual positions; White must be careful not to overextend.",
  "Scandinavian Defense":
    "For Black players who want a simple, direct answer to 1.e4 with clear plans. 1…d5 challenges e4 at once; after "
    + "2.exd5 Black recaptures with the queen or the knight and develops quickly. Solid and easy to learn, with less "
    + "theory than most defenses.",
  "Nimzowitsch Defense":
    "An offbeat answer to 1.e4 for players who like unusual positions. 1…Nc6 develops at once and aims for …d5 or …e5. "
    + "Little theory, but White can grab space.",
  "Modern Defense":
    "For Black players who like flexible, hypermodern play. Black fianchettos with …g6 and …Bg7, lets White build a big "
    + "center and attacks it later with …c5, …d6 or …e5. Very flexible, but gives White a lot of space.",
  "King's Pawn Game":
    "The most popular first move: 1.e4 takes the center and opens lines for the queen and bishop, leading to open, "
    + "tactical games. This family holds Black's less common replies and lines not covered by named openings like the "
    + "Sicilian or the French.",
  "Pterodactyl Defense":
    "A Modern Defense offshoot: Black combines …g6 and …Bg7 with an early …c5, often adding …Qa5 to pressure White's "
    + "center and dark squares. Offbeat and aggressive.",
  "Pirc Defense":
    "For Black players who like counterattacking from a compact position. Black plays …d6, …Nf6 and …g6, lets White "
    + "build a center, then strikes back with …e5 or …c5. Flexible, but White gets attacking chances.",
  "Rat Defense":
    "An offbeat …d6 setup for Black against 1.e4, related to the Pirc and Modern. Black keeps a compact position and "
    + "counterattacks later with …e5 or …c5. Flexible, with little theory.",
  "Owen Defense":
    "An offbeat answer to 1.e4: 1…b6 prepares …Bb7 to pressure e4 from the side. Hypermodern and rare; White gets the "
    + "center freely.",
  "Lion Defense":
    "A Philidor-like setup for Black with …d6, …Nf6, …Nbd7 and …e5, keeping a solid, compact center. A club favorite "
    + "with less theory than the Pirc.",
  "Borg Defense":
    "A provocative reply, 1…g5 (the Grob with colors reversed), preparing …Bg7 but weakening Black's kingside. Rare; "
    + "mostly a surprise.",
  "St. George Defense":
    "An offbeat answer to 1.e4: 1…a6 prepares …b5 and …Bb7. Famous for Tony Miles beating world champion Karpov with "
    + "it in 1980; otherwise a rare surprise weapon.",
  "Carr Defense":
    "A rare, mostly harmless reply: 1…h6 does nothing for the center or development. White gets a free hand.",
  "Goldsmith Defense":
    "A rare reply, 1…h5, that weakens Black's kingside without contesting the center. A curiosity.",
  "Ware Defense":
    "A rare reply, 1…a5, that does little for development or the center. A curiosity.",
  "Barnes Defense":
    "A dubious reply: 1…f6 takes the knight's best square and weakens the diagonal to Black's king. White gets a free "
    + "center.",
  "Czech Defense":
    "A Pirc-like setup where Black plays …c6 instead of …g6, preparing …e5 or …b5. Solid and flexible, with less "
    + "theory than the main Pirc.",
  "Duras Gambit":
    "A risky reply, 1…f5, that offers a pawn and weakens Black's king. Rarely played; White does well by taking.",
  "Fried Fox Defense":
    "A joke line: after 1…f6 2.d4, Black walks the king to f7. Not a serious opening.",
  "Hippopotamus Defense":
    "An offbeat reply, 1…Nh6, often heading for the Hippopotamus setup, where Black develops behind a row of pawns on "
    + "the sixth rank. Rare and passive.",
  "Lemming Defense":
    "A rare reply, 1…Na6, that puts the knight on the edge. A curiosity.",

  // ---------- C: open games and the French ----------
  "Ruy Lopez":
    "For players who want rich, strategic positions and long-term pressure. White's bishop attacks the knight that "
    + "defends e5, building slow pressure on Black's center. One of the oldest and most deeply studied openings, played "
    + "at every level.",
  "King's Gambit":
    "For White players who love attacking chess. 2.f4 offers a pawn to open the f-file and pull Black's e-pawn away "
    + "from the center. Romantic and sharp; Black can take the pawn or decline it.",
  "French Defense":
    "For Black players who like solid, counterattacking structures. 1…e6 prepares …d5; White often gains space with e5 "
    + "and Black hits back at the center with …c5 and …f6. The price is a light-squared bishop that is often hemmed in.",
  "Italian Game":
    "A good first opening for players who like open, active games: develop fast, castle early and look for chances "
    + "against the enemy king. White's bishop goes to c4, aiming at f7, the weak point beside Black's king, and c3 with "
    + "d4 builds a pawn center. Quiet versions with d3 are slow and strategic; the Evans Gambit and Fried Liver are "
    + "sharp attacks.",
  "Scotch Game":
    "For White players who want an open, direct game. 3.d4 strikes at the center at once; after the trade on d4 White "
    + "gets space and active pieces. Less theory than the Ruy Lopez.",
  "Petrov's Defense":
    "For Black players who want a very solid, symmetrical answer to 2.Nf3. Black counterattacks White's e4 pawn instead "
    + "of defending e5. Known for its drawish reputation at the top level; hard to beat.",
  "Bishop's Opening":
    "For White players who like flexible attacking setups. 2.Bc4 aims at f7 right away and can transpose into the "
    + "Italian or the Vienna. Sound, with less theory than the main lines.",
  "Four Knights Game":
    "For players who like simple, classical development. Both sides bring out their knights first, giving a "
    + "symmetrical, solid game. Easy to learn; lines like the Spanish Four Knights add some sting.",
  "Vienna Game":
    "For White players who want attacking options with less theory. 2.Nc3 supports a later f4 push, a delayed King's "
    + "Gambit, while keeping a solid position.",
  "Philidor Defense":
    "For Black players who want a solid, compact setup. 2…d6 defends e5 with a pawn, keeping a firm but somewhat "
    + "passive center. Easy to learn; White gets more space.",
  "Latvian Gambit":
    "A sharp, risky gambit for Black: 2…f5 counterattacks at once. Considered unsound at a high level but full of "
    + "traps; a surprise weapon for fast games.",
  "Center Game":
    "An early central break for White: 2.d4, and after 2…exd4 the queen recaptures. Open and direct, but the queen can "
    + "be chased with …Nc6. Rare at the top level.",
  "Vienna Gambit":
    "The Vienna Game with an early f4: White offers a pawn to open the f-file and attack, like a King's Gambit with Nc3 "
    + "already played. Sharp and attacking.",
  "Ponziani Opening":
    "An old, offbeat choice for White: 3.c3 prepares d4 to build a full pawn center. Less common than 3.Bc4 or 3.Bb5, "
    + "with tricky lines for both sides.",
  "Danish Gambit":
    "For White players who want a fast attack at the cost of pawns. White offers one or two pawns for a big lead in "
    + "development and two bishops aimed at Black's king. Very sharp; Black must know when to give material back.",
  "Three Knights Opening":
    "A quiet, flexible way for White to develop: 3.Nc3 brings out the other knight and often transposes to the Four "
    + "Knights. Solid, with little theory.",
  "Elephant Gambit":
    "A risky gambit for Black: 2…d5 counterattacks in the center right away. Considered dubious but tricky; a surprise "
    + "weapon.",
  "King's Knight Opening":
    "The most natural follow-up to 1.e4 e5: 2.Nf3 attacks e5 and develops. This family holds the lines after 2.Nf3 that "
    + "aren't covered by named openings like the Ruy Lopez or the Italian.",
  "King's Pawn Opening":
    "Rare second moves for White after 1.e4 e5, such as early queen moves or b3. Mostly offbeat surprise tries.",
  "Portuguese Opening":
    "An offbeat second move, 2.Bb5, developing the bishop before the knight. Rare and mostly a surprise.",
  "Bongcloud Attack":
    "A joke opening: White walks the king to e2 on move two. Famous from online blitz; not for serious play.",
  "Dresden Opening":
    "A tricky, rare line where White plays an early c4 and takes on e5 with the knight. A surprise weapon, not a "
    + "serious system.",
  "Gunderam Defense":
    "An offbeat reply, 2…Qe7, defending e5 with the queen. It blocks Black's bishop; rare.",
  "Irish Gambit":
    "A dubious sacrifice: 3.Nxe5 gives a knight for a pawn, hoping for a big center. Not sound; a joke or a surprise.",

  // ---------- D: closed games (1.d4 d5) and the Grünfeld ----------
  "Queen's Gambit":
    "For players who like steady pressure and strategic play more than early tactics. White aims for a strong center "
    + "and lasting space. The c-pawn is offered to lure Black's d5 pawn away from the center, but it isn't a real "
    + "sacrifice: White usually wins it back. Black either takes it (Accepted) or holds d5 with …e6 (Declined).",
  "Grünfeld Defense":
    "For Black players who like dynamic counterplay. Black lets White build a big pawn center, then attacks it with "
    + "pieces and pawns, especially the bishop on g7 and …c5. Sharp and heavily analyzed; it rewards preparation.",
  "Semi-Slav Defense":
    "For Black players who want a solid structure with sharp counterplay. Black combines …c6 and …e6 into a strong "
    + "pawn triangle; some lines, like the Meran and the Botvinnik, are among the sharpest in chess.",
  "Blackmar-Diemer Gambit":
    "For White players who want an aggressive attack against 1…d5. White gives up the e-pawn for quick development and "
    + "an open f-file. Risky but full of attacking chances; popular at club level.",
  "Slav Defense":
    "For Black players who want a solid answer to the Queen's Gambit that keeps the light-squared bishop free. …c6 "
    + "supports d5 without blocking the bishop the way …e6 would. Sound and reliable.",
  "Tarrasch Defense":
    "For Black players who want free, active piece play and will accept a weakness for it. …c5 challenges White's "
    + "center and usually leaves Black with an isolated d-pawn but easy development. Active and principled.",
  "Neo-Grünfeld Defense":
    "A Grünfeld-style setup for Black against White's early f3 or g3: Black fianchettos and strikes with …d5. Dynamic "
    + "and flexible.",
  "Richter-Veresov Attack":
    "For White players who want an offbeat, active system after 1.d4. White plays Nc3 and Bg5, aiming for a quick e4. "
    + "Little theory and unbalanced positions.",
  "Rubinstein Opening":
    "A solid, slow White system with e3, Bd3, b3 and Bb2, building pressure along the long diagonal. Safe and simple, "
    + "for players who want to avoid theory.",
  "Amazon Attack":
    "An offbeat early queen move, 2.Qd3, aiming for e4. Rare; it gives Black a target to hit while developing.",
  "Rapport-Jobava System":
    "A modern, aggressive London-style system: White plays Nc3 and Bf4, often aiming for Nb5 against Black's "
    + "queenside. Popular at club level, with less theory than mainstream 1.d4.",

  // ---------- E: Indian defenses ----------
  "King's Indian Defense":
    "For Black players who want a fighting game with kingside attacking chances. Black lets White take the center, "
    + "castles behind a fianchettoed bishop, then strikes back with …e5 or …c5. Often a race: White on the queenside, "
    + "Black on the kingside.",
  "Nimzo-Indian Defense":
    "For Black players who like strategic battles over piece activity and pawn structure. …Bb4 pins the knight to stop "
    + "e4, often giving up the bishop pair to double White's pawns. Sound and respected at every level.",
  "Queen's Indian Defense":
    "For Black players who want a solid, flexible defense. Black fianchettos with …b6 and …Bb7 to control e4 from the "
    + "side. Calm and strategic.",
  "Catalan Opening":
    "For White players who like long-term positional pressure. White combines the Queen's Gambit with a fianchettoed "
    + "bishop on g2 aimed at Black's queenside. Subtle and strategic; a favorite of top players.",
  "Bogo-Indian Defense":
    "A solid, simple answer for Black: when White avoids the Nimzo-Indian with Nf3, …Bb4+ checks anyway, often "
    + "trading pieces to ease Black's game. Sound, with little theory.",
  "Blumenfeld Countergambit":
    "An aggressive pawn offer for Black: …b5 aims to break up White's center and build a strong central pawn mass. "
    + "Sharp and rare.",
  "Queen's Pawn":
    "Rare White tries against a King's Indian setup, such as an early Qc2. Offbeat lines with little theory.",
};
