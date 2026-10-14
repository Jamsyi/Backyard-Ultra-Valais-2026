/**
 * FONCTION PRINCIPALE : Gère la logique de la course
 */
function gererStatutGeneral(dossard) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const LIMITE_INFINITY = 100;
  const PREMIER_EXPLORER = 101;
  const ONGLET_INFINITY = "INFINITY";
  const ONGLET_EXPLORER = "EXPLORER";

  // 1. CHOIX DE LA FEUILLE DE LOGS SELON LE DOSSARD
  const nomFeuilleLog =
    dossard <= LIMITE_INFINITY ? ONGLET_INFINITY : ONGLET_EXPLORER;
  const sheetLogs = ss.getSheetByName(nomFeuilleLog);

  if (!sheetLogs) {
    Browser.msgBox(
      "ERREUR",
      "L'onglet '" + nomFeuilleLog + "' est absent. Créez-le.",
      Browser.Buttons.OK,
    );
    return;
  }

  // 1. SCAN DES GRILLES DE COURSE POUR TROUVER LE DOSSARD
  // La grille peut être affichée dans un onglet différent de celui actif
  // lorsque la fonction est appelée depuis un bouton.
  const emplacementDossard = trouverCelluleDossard_(ss, dossard);
  const celluleDossard = emplacementDossard
    ? emplacementDossard.cellule
    : null;

  if (!celluleDossard) {
    Browser.msgBox(
      "ERREUR",
      "Dossard " + dossard + " introuvable dans les grilles de course",
      Browser.Buttons.OK,
    );
    return;
  }

  const couleurActuelle = celluleDossard.getBackground();
  const ligneMoyenne = celluleDossard.getRow();

  // 2. CONFIGURATION DATES & RÈGLES
  // Date courante : les dates de départ ci-dessous indiquent déjà leur fuseau.
  const maintenant = new Date();

  const DEPART_1 = new Date("2026-10-17T10:00:00+02:00");
  const DEPART_2 = new Date("2026-10-18T10:20:00+02:00");
  const MAX_TOURS_V2 = 7;
  let departReference = dossard >= PREMIER_EXPLORER ? DEPART_2 : DEPART_1;

  // COULEURS
  const BLANC = "#ffffff";
  const NOIR = "#000000";
  const VERT = "#00ff00";
  const ROUGE = "#ff0000";
  const OR = "#ffd700";

  // 3. ANALYSE DE LA LIGNE DU COUREUR DANS LA FEUILLE LOG
  const dataLogs = sheetLogs.getDataRange().getValues();
  let ligneCoureur = -1;

  // Chercher la ligne correspondant au dossard (colonne A)
  for (let i = 0; i < dataLogs.length; i++) {
    if (dataLogs[i][0] == dossard) {
      ligneCoureur = i + 1; // Index 1-based
      break;
    }
  }

  if (ligneCoureur === -1) {
    Browser.msgBox(
      "ERREUR",
      "Dossard " + dossard + " non trouvé dans l'onglet " + nomFeuilleLog,
      Browser.Buttons.OK,
    );
    return;
  }

  // Calcul du nombre de tours déjà faits (colonnes de tours : à partir de G = index 6)
  const rowData = dataLogs[ligneCoureur - 1];
  let nombreToursFaits = 0;
  for (let c = 6; c < rowData.length; c++) {
    // Si la case n'est pas vide (contient un chrono mm:ss), on compte un tour
    if (rowData[c] && rowData[c].toString().trim() !== "") {
      nombreToursFaits++;
    }
  }

  // 4. ACTIONS (NEUTRE -> VERT -> ROUGE -> RESET)
  if (
    couleurActuelle === BLANC ||
    couleurActuelle === "rgba(0,0,0,0)" ||
    couleurActuelle === "#ffffffff"
  ) {
    if (
      dossard >= PREMIER_EXPLORER &&
      nombreToursFaits >= MAX_TOURS_V2
    ) {
      Browser.msgBox(
        "STOP",
        "Dossard " + dossard + " a terminé ses " + MAX_TOURS_V2 + " tours.",
        Browser.Buttons.OK,
      );
      return;
    }
    celluleDossard.setBackground(VERT).setFontColor(VERT);
    nombreToursFaits++;

    // On s'aligne totalement sur le web : calcul du temps brut par rapport au départ
    let diffMs = maintenant.getTime() - departReference.getTime();

    // Si on valide AVANT le grand départ de la course, le temps du coureur est 0.
    let msCurrentHour = 0;
    if (diffMs > 0) {
      // S'il a fini APRÈS le départ, on ne garde que les minutes/secondes de la boucle en cours
      msCurrentHour = diffMs % 3600000;
    }

    // Formatage en mm:ss uniquement
    let minutes = Math.floor(msCurrentHour / 60000);
    let secondes = Math.floor((msCurrentHour % 60000) / 1000);
    let formatMmSs =
      (minutes < 10 ? "0" : "") +
      minutes +
      ":" +
      (secondes < 10 ? "0" : "") +
      secondes;

    // Colonne dynamique pour le tour (G=7, H=8, etc.)
    sheetLogs.getRange(ligneCoureur, 6 + nombreToursFaits).setValue(formatMmSs);
    sheetLogs.getRange(ligneCoureur, 4).setValue("Au repos");

    if (dossard >= PREMIER_EXPLORER && nombreToursFaits === MAX_TOURS_V2) {
      celluleDossard.setBackground(OR).setFontColor(OR);
    }
  } else if (couleurActuelle === VERT || couleurActuelle === OR) {
    if (
      Browser.msgBox(
        "CONFIRMATION",
        "Éliminer le dossard " + dossard + " ?",
        Browser.Buttons.YES_NO,
      ) === "yes"
    ) {
      celluleDossard.setBackground(ROUGE).setFontColor(ROUGE);
      sheetLogs.getRange(ligneCoureur, 4).setValue("DNF"); // Met à jour le statut en DNF
    }
  } else {
    if (
      Browser.msgBox(
        "RESET",
        "Remettre le dossard " + dossard + " en blanc ?",
        Browser.Buttons.YES_NO,
      ) === "yes"
    ) {
      celluleDossard.setBackground(BLANC).setFontColor(NOIR);
      sheetLogs.getRange(ligneCoureur, 4).setValue("En cours");
    }
  }
}

// FORMATAGE DUREE
function formaterDuree(ms) {
  if (ms < 0) return "0s";
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return (h > 0 ? h + "h " : "") + m + "m " + (s < 10 ? "0" : "") + s + "s";
}

// HELPER: Convertit "1h 20m 30s" en millisecondes
function parseDureePourMs(dureeStr) {
  if (!dureeStr) return 0;
  let ms = 0;
  let matchH = dureeStr.match(/(\d+)h/);
  let matchM = dureeStr.match(/(\d+)m/);
  let matchS = dureeStr.match(/(\d+)s/);

  if (matchH) ms += parseInt(matchH[1]) * 3600000;
  if (matchM) ms += parseInt(matchM[1]) * 60000;
  if (matchS) ms += parseInt(matchS[1]) * 1000;
  return ms;
}

/**
 * Trouve un dossard dans la grille de course, quel que soit l'onglet actif.
 * Les valeurs importées comme texte (par exemple "144 ") sont normalisées.
 */
function trouverCelluleDossard_(ss, dossard) {
  const dossardRecherche = String(dossard).trim();
  const plages = obtenirPlagesGrille_(ss);

  for (let i = 0; i < plages.length; i++) {
    const plageGrille = plages[i];
    const valeursGrille = plageGrille.getDisplayValues();
    for (let r = 0; r < valeursGrille.length; r++) {
      for (let c = 0; c < valeursGrille[r].length; c++) {
        if (String(valeursGrille[r][c]).trim() === dossardRecherche) {
          return {
            cellule: plageGrille.getCell(r + 1, c + 1),
          };
        }
      }
    }
  }

  return null;
}

/**
 * Retourne les deux zones fixes de la feuille sur laquelle les boutons sont affichés.
 * INFINITY : B2:T20, EXPLORER : B24:T34.
 */
function obtenirPlagesGrille_(ss) {
  const sheet = ss.getActiveSheet();
  return [
    sheet.getRange("B2:T20"),
    sheet.getRange("B24:T34"),
  ];
}

// --- LES 170 FONCTIONS POUR LES BOUTONS ---
function dossard1() {
  gererStatutGeneral(1);
}
function dossard2() {
  gererStatutGeneral(2);
}
function dossard3() {
  gererStatutGeneral(3);
}
function dossard4() {
  gererStatutGeneral(4);
}
function dossard5() {
  gererStatutGeneral(5);
}
function dossard6() {
  gererStatutGeneral(6);
}
function dossard7() {
  gererStatutGeneral(7);
}
function dossard8() {
  gererStatutGeneral(8);
}
function dossard9() {
  gererStatutGeneral(9);
}
function dossard10() {
  gererStatutGeneral(10);
}
function dossard11() {
  gererStatutGeneral(11);
}
function dossard12() {
  gererStatutGeneral(12);
}
function dossard13() {
  gererStatutGeneral(13);
}
function dossard14() {
  gererStatutGeneral(14);
}
function dossard15() {
  gererStatutGeneral(15);
}
function dossard16() {
  gererStatutGeneral(16);
}
function dossard17() {
  gererStatutGeneral(17);
}
function dossard18() {
  gererStatutGeneral(18);
}
function dossard19() {
  gererStatutGeneral(19);
}
function dossard20() {
  gererStatutGeneral(20);
}
function dossard21() {
  gererStatutGeneral(21);
}
function dossard22() {
  gererStatutGeneral(22);
}
function dossard23() {
  gererStatutGeneral(23);
}
function dossard24() {
  gererStatutGeneral(24);
}
function dossard25() {
  gererStatutGeneral(25);
}
function dossard26() {
  gererStatutGeneral(26);
}
function dossard27() {
  gererStatutGeneral(27);
}
function dossard28() {
  gererStatutGeneral(28);
}
function dossard29() {
  gererStatutGeneral(29);
}
function dossard30() {
  gererStatutGeneral(30);
}
function dossard31() {
  gererStatutGeneral(31);
}
function dossard32() {
  gererStatutGeneral(32);
}
function dossard33() {
  gererStatutGeneral(33);
}
function dossard34() {
  gererStatutGeneral(34);
}
function dossard35() {
  gererStatutGeneral(35);
}
function dossard36() {
  gererStatutGeneral(36);
}
function dossard37() {
  gererStatutGeneral(37);
}
function dossard38() {
  gererStatutGeneral(38);
}
function dossard39() {
  gererStatutGeneral(39);
}
function dossard40() {
  gererStatutGeneral(40);
}
function dossard41() {
  gererStatutGeneral(41);
}
function dossard42() {
  gererStatutGeneral(42);
}
function dossard43() {
  gererStatutGeneral(43);
}
function dossard44() {
  gererStatutGeneral(44);
}
function dossard45() {
  gererStatutGeneral(45);
}
function dossard46() {
  gererStatutGeneral(46);
}
function dossard47() {
  gererStatutGeneral(47);
}
function dossard48() {
  gererStatutGeneral(48);
}
function dossard49() {
  gererStatutGeneral(49);
}
function dossard50() {
  gererStatutGeneral(50);
}
function dossard51() {
  gererStatutGeneral(51);
}
function dossard52() {
  gererStatutGeneral(52);
}
function dossard53() {
  gererStatutGeneral(53);
}
function dossard54() {
  gererStatutGeneral(54);
}
function dossard55() {
  gererStatutGeneral(55);
}
function dossard56() {
  gererStatutGeneral(56);
}
function dossard57() {
  gererStatutGeneral(57);
}
function dossard58() {
  gererStatutGeneral(58);
}
function dossard59() {
  gererStatutGeneral(59);
}
function dossard60() {
  gererStatutGeneral(60);
}
function dossard61() {
  gererStatutGeneral(61);
}
function dossard62() {
  gererStatutGeneral(62);
}
function dossard63() {
  gererStatutGeneral(63);
}
function dossard64() {
  gererStatutGeneral(64);
}
function dossard65() {
  gererStatutGeneral(65);
}
function dossard66() {
  gererStatutGeneral(66);
}
function dossard67() {
  gererStatutGeneral(67);
}
function dossard68() {
  gererStatutGeneral(68);
}
function dossard69() {
  gererStatutGeneral(69);
}
function dossard70() {
  gererStatutGeneral(70);
}
function dossard71() {
  gererStatutGeneral(71);
}
function dossard72() {
  gererStatutGeneral(72);
}
function dossard73() {
  gererStatutGeneral(73);
}
function dossard74() {
  gererStatutGeneral(74);
}
function dossard75() {
  gererStatutGeneral(75);
}
function dossard76() {
  gererStatutGeneral(76);
}
function dossard77() {
  gererStatutGeneral(77);
}
function dossard78() {
  gererStatutGeneral(78);
}
function dossard79() {
  gererStatutGeneral(79);
}
function dossard80() {
  gererStatutGeneral(80);
}
function dossard81() {
  gererStatutGeneral(81);
}
function dossard82() {
  gererStatutGeneral(82);
}
function dossard83() {
  gererStatutGeneral(83);
}
function dossard84() {
  gererStatutGeneral(84);
}
function dossard85() {
  gererStatutGeneral(85);
}
function dossard86() {
  gererStatutGeneral(86);
}
function dossard87() {
  gererStatutGeneral(87);
}
function dossard88() {
  gererStatutGeneral(88);
}
function dossard89() {
  gererStatutGeneral(89);
}
function dossard90() {
  gererStatutGeneral(90);
}
function dossard91() {
  gererStatutGeneral(91);
}
function dossard92() {
  gererStatutGeneral(92);
}
function dossard93() {
  gererStatutGeneral(93);
}
function dossard94() {
  gererStatutGeneral(94);
}
function dossard95() {
  gererStatutGeneral(95);
}
function dossard96() {
  gererStatutGeneral(96);
}
function dossard97() {
  gererStatutGeneral(97);
}
function dossard98() {
  gererStatutGeneral(98);
}
function dossard99() {
  gererStatutGeneral(99);
}
function dossard100() {
  gererStatutGeneral(100);
}
function dossard101() {
  gererStatutGeneral(101);
}
function dossard102() {
  gererStatutGeneral(102);
}
function dossard103() {
  gererStatutGeneral(103);
}
function dossard104() {
  gererStatutGeneral(104);
}
function dossard105() {
  gererStatutGeneral(105);
}
function dossard106() {
  gererStatutGeneral(106);
}
function dossard107() {
  gererStatutGeneral(107);
}
function dossard108() {
  gererStatutGeneral(108);
}
function dossard109() {
  gererStatutGeneral(109);
}
function dossard110() {
  gererStatutGeneral(110);
}
function dossard111() {
  gererStatutGeneral(111);
}
function dossard112() {
  gererStatutGeneral(112);
}
function dossard113() {
  gererStatutGeneral(113);
}
function dossard114() {
  gererStatutGeneral(114);
}
function dossard115() {
  gererStatutGeneral(115);
}
function dossard116() {
  gererStatutGeneral(116);
}
function dossard117() {
  gererStatutGeneral(117);
}
function dossard118() {
  gererStatutGeneral(118);
}
function dossard119() {
  gererStatutGeneral(119);
}
function dossard120() {
  gererStatutGeneral(120);
}
function dossard121() {
  gererStatutGeneral(121);
}
function dossard122() {
  gererStatutGeneral(122);
}
function dossard123() {
  gererStatutGeneral(123);
}
function dossard124() {
  gererStatutGeneral(124);
}
function dossard125() {
  gererStatutGeneral(125);
}
function dossard126() {
  gererStatutGeneral(126);
}
function dossard127() {
  gererStatutGeneral(127);
}
function dossard128() {
  gererStatutGeneral(128);
}
function dossard129() {
  gererStatutGeneral(129);
}
function dossard130() {
  gererStatutGeneral(130);
}
function dossard131() {
  gererStatutGeneral(131);
}
function dossard132() {
  gererStatutGeneral(132);
}
function dossard133() {
  gererStatutGeneral(133);
}
function dossard134() {
  gererStatutGeneral(134);
}
function dossard135() {
  gererStatutGeneral(135);
}
function dossard136() {
  gererStatutGeneral(136);
}
function dossard137() {
  gererStatutGeneral(137);
}
function dossard138() {
  gererStatutGeneral(138);
}
function dossard139() {
  gererStatutGeneral(139);
}
function dossard140() {
  gererStatutGeneral(140);
}
function dossard141() {
  gererStatutGeneral(141);
}
function dossard142() {
  gererStatutGeneral(142);
}
function dossard143() {
  gererStatutGeneral(143);
}
function dossard144() {
  gererStatutGeneral(144);
}
function dossard145() {
  gererStatutGeneral(145);
}
function dossard146() {
  gererStatutGeneral(146);
}
function dossard147() {
  gererStatutGeneral(147);
}
function dossard148() {
  gererStatutGeneral(148);
}
function dossard149() {
  gererStatutGeneral(149);
}
function dossard150() {
  gererStatutGeneral(150);
}
function dossard151() {
  gererStatutGeneral(151);
}
function dossard152() {
  gererStatutGeneral(152);
}
function dossard153() {
  gererStatutGeneral(153);
}
function dossard154() {
  gererStatutGeneral(154);
}
function dossard155() {
  gererStatutGeneral(155);
}
function dossard156() {
  gererStatutGeneral(156);
}
function dossard157() {
  gererStatutGeneral(157);
}
function dossard158() {
  gererStatutGeneral(158);
}
function dossard159() {
  gererStatutGeneral(159);
}
function dossard160() {
  gererStatutGeneral(160);
}
function dossard161() {
  gererStatutGeneral(161);
}
function dossard162() {
  gererStatutGeneral(162);
}
function dossard163() {
  gererStatutGeneral(163);
}
function dossard164() {
  gererStatutGeneral(164);
}
function dossard165() {
  gererStatutGeneral(165);
}
function dossard166() {
  gererStatutGeneral(166);
}
function dossard167() {
  gererStatutGeneral(167);
}
function dossard168() {
  gererStatutGeneral(168);
}
function dossard169() {
  gererStatutGeneral(169);
}
function dossard170() {
  gererStatutGeneral(170);
}

/**
 * RESET VAGUE 1 (Dossards 1-100)
 */
function resetVague1() {
  const confirm = Browser.msgBox(
    "⚠️ ATTENTION VAGUE 1",
    "Voulez-vous clôturer le tour pour les dossards 1 à 100 ? \n(Les blancs passeront en ROUGE, les verts en BLANC)",
    Browser.Buttons.YES_NO,
  );
  if (confirm === "yes") {
    resetZoneSpecifique(1, 100);
  }
}

/**
 * RESET VAGUE 2 (Dossards 101-170)
 */
function resetVague2() {
  const confirm = Browser.msgBox(
    "⚠️ ATTENTION VAGUE 2",
    "Voulez-vous clôturer le tour pour les dossards 101 à 170 ? \n(Les blancs passeront en ROUGE, les verts en BLANC)",
    Browser.Buttons.YES_NO,
  );
  if (confirm === "yes") {
    resetZoneSpecifique(101, 170);
  }
}

/**
 * FONCTION DE NETTOYAGE (Logique interne)
 */
function resetZoneSpecifique(debut, fin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const plagesGrille = obtenirPlagesGrille_(ss);

  // Couleurs
  const BLANC = "#ffffff";
  const VERT = "#00ff00";
  const ROUGE = "#ff0000";
  const OR = "#ffd700";
  const NOIR = "#000000";

  for (let p = 0; p < plagesGrille.length; p++) {
    const plageGrille = plagesGrille[p];
    const valeurs = plageGrille.getValues();
    for (let r = 0; r < valeurs.length; r++) {
      for (let c = 0; c < valeurs[r].length; c++) {
        let dossard = valeurs[r][c];

        if (dossard >= debut && dossard <= fin) {
          let cellule = plageGrille.getCell(r + 1, c + 1);
          let couleur = cellule.getBackground();

        // 1. Si VERT ou OR : Le coureur repart pour un tour
        if (couleur === VERT || couleur === OR) {
          cellule.setBackground(BLANC).setFontColor(NOIR);
          mettreAJourStatutDossard_(ss, dossard, "En cours");
        }
        // 2. Si BLANC (et non vide) : Le coureur n'a pas fini à temps -> ÉLIMINÉ
        else if (
          (couleur === BLANC ||
            couleur === "rgba(0,0,0,0)" ||
            couleur === "#ffffffff") &&
          dossard !== ""
        ) {
          cellule.setBackground(ROUGE).setFontColor(ROUGE);
          mettreAJourStatutDossard_(
            ss,
            dossard,
            trouverNombreToursDossard_(ss, dossard) === 0 ? "DNS" : "DNF",
          );
        }
          // 3. Si ROUGE : On ignore (déjà éliminé au tour précédent)
        }
      }
    }
  }
  Browser.msgBox(
    "✅ TERMINÉ",
    "La grille a été mise à jour.",
    Browser.Buttons.OK,
  );
}

function trouverNombreToursDossard_(ss, dossard) {
  const nomFeuilleLog = dossard <= 100 ? "INFINITY" : "EXPLORER";
  const sheetLogs = ss.getSheetByName(nomFeuilleLog);
  if (!sheetLogs) return 0;

  const dataLogs = sheetLogs.getDataRange().getValues();
  for (let i = 0; i < dataLogs.length; i++) {
    if (dataLogs[i][0] == dossard) {
      let toursFaits = 0;
      for (let c = 6; c < dataLogs[i].length; c++) {
        if (dataLogs[i][c] && dataLogs[i][c].toString().trim() !== "") {
          toursFaits++;
        }
      }
      return toursFaits;
    }
  }
  return 0;
}

function mettreAJourStatutDossard_(ss, dossard, statut) {
  const nomFeuilleLog = dossard <= 100 ? "INFINITY" : "EXPLORER";
  const sheetLogs = ss.getSheetByName(nomFeuilleLog);
  if (!sheetLogs) return;

  const dataLogs = sheetLogs.getDataRange().getValues();
  for (let i = 0; i < dataLogs.length; i++) {
    if (dataLogs[i][0] == dossard) {
      sheetLogs.getRange(i + 1, 4).setValue(statut);
      return;
    }
  }
}

/**
 * Affiche le panneau latéral avec les chronos en temps réel
 */
function afficherChronosDynamiques() {
  const html = HtmlService.createHtmlOutputFromFile("Timer")
    .setTitle("Chronos Course")
    .setWidth(300);
  SpreadsheetApp.getUi().showSidebar(html);
}

/**
 * Crée un menu "Course" personnalisé à l'ouverture du fichier
 */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu("⏱️ Course")
    .addItem("Afficher les Chronos dynamiques", "afficherChronosDynamiques")
    .addToUi();
}
