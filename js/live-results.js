/**
 * Script pour charger les résultats en live depuis Google Sheets
 * 
 * CONFIGURATION REQUISE:
 * 1. Créez un Google Sheet avec les colonnes: Rang, Nom, Prénom, Genre, Boucles, Distance
 * 2. Partagez le sheet en "Accessible à tous avec le lien"
 * 3. Copiez l'ID du sheet (dans l'URL)
 * 4. Remplacez SHEET_ID ci-dessous
 */

// ⚙️ CONFIGURATION - REMPLACEZ CES VALEURS
const SHEET_ID = '1DS4JretTSJHXETuwAp1chZJ0parXfIzHnrm7sj9ZxIQ'; // Ex: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
const SHEET_NAME = 'infinity'; // Nom de l'onglet principal (Format INFINITY)
const SHEET_NAME_EXPLORER = 'explorer'; // Nom du 2e onglet (Format Explorer)
const API_KEY = 'VOTRE_API_KEY_ICI'; // Optionnel mais recommandé pour éviter les limites de quota

// Constructeur d'URL pour l'API Google Sheets (GViz)
function getSheetUrl(sheetName) {
  return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
}

// Variables pour mettre en cache les données des participants
let participantsCache = null;

async function getParticipantsData() {
  if (participantsCache) return participantsCache;
  try {
    // Utilisation d'un chemin relatif pour fonctionner en local et sur serveur
    const response = await fetch('../../participants/les des participants.csv');
    const text = await response.text();
    const lines = text.split('\n');
    participantsCache = {};
    
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const parts = line.split(';');
      // Format: N° dossard;Prénom;Nom;Genre;Canton;Club / Entreprise / Groupe;Afficher localisation
      const dossardStr = parts[0].trim();
      participantsCache[dossardStr] = {
        genre: (parts[3] || '').trim(),
        origine: (parts[4] || '').trim(),
        club: (parts[5] || '').trim()
      };
    }
    return participantsCache;
  } catch (error) {
    console.error('Erreur lors du chargement du CSV des participants:', error);
    return {};
  }
}

// Fonction pour charger les résultats depuis Google Sheets
async function loadLiveResults(sheetName = SHEET_NAME) {
  try {
    const participantsData = await getParticipantsData();
    const response = await fetch(getSheetUrl(sheetName));
    const text = await response.text();
    
    // Google Sheets renvoie du JSONP, on doit extraire le JSON
    const json = JSON.parse(text.substr(47).slice(0, -2));
    
    const rows = json.table.rows;
    let results = [];
    
    // Parser les données (en sautant l'en-tête)
    rows.forEach((row, index) => {
      if (!row || !row.c) return;
      if (index === 0 && row.c[0] && typeof row.c[0].v === 'string' && row.c[0].v.toLowerCase().includes('dossard')) return;
      
      const dossard = row.c[0]?.v != null ? String(row.c[0].v).trim() : '';
      if (!dossard) return;

      const prenom = row.c[1]?.v || '';
      const nom = row.c[2]?.v || '';
      
      // Ignorer les lignes sans nom ni prénom
      if (!nom.toString().trim() && !prenom.toString().trim()) return;

      const statut = row.c[3]?.v || '';
      // On privilégie la version formatée (.f) du temps si disponible (ex: 01:23:45), sinon la valeur brute (.v)
      const tempsMoyen = row.c[4]?.f || row.c[4]?.v || '-';
      const tempsTotal = row.c[5]?.f || row.c[5]?.v || '-';
      
      let tours = 0;
      // Compter les tours (colonnes 6 à ... qui contiennent une valeur)
      for(let i = 6; i < row.c.length; i++) {
        if(row.c[i] && row.c[i].v !== null && row.c[i].v !== '') {
          tours++;
        }
      }
      
      let allure = '-';
      if (tours > 0 && tempsMoyen && tempsMoyen !== '-') {
        const timeStr = String(tempsMoyen).trim();
        const timeParts = timeStr.split(':');
        let totalMinutes = 0;
        
        if (timeParts.length === 3) {
          // Format typique: mm:ss:ms. (ex: 39:16:49 pour 39 min et 16 secondes)
          totalMinutes = parseInt(timeParts[0], 10) + (parseInt(timeParts[1], 10) / 60);
        } else if (timeParts.length === 2) {
          // Si le premier chiffre est grand (ex: 45:30), ce sont des mm:ss. 
          // S'il est petit (ex: 01:05), ce sont des HH:mm.
          const part0 = parseInt(timeParts[0], 10);
          const part1 = parseInt(timeParts[1], 10);
          if (part0 > 3) {
            totalMinutes = part0 + (part1 / 60);
          } else {
            totalMinutes = part0 * 60 + part1;
          }
        } else {
          // Peut-être un format JS decimal de Google Sheets. 1 jour = 24h.
          const decimalVal = parseFloat(timeStr);
          if (!isNaN(decimalVal) && decimalVal < 100) { 
             totalMinutes = decimalVal * 24 * 60;
          }
        }
        
        if (!isNaN(totalMinutes) && totalMinutes > 0) {
          const allureDec = totalMinutes / 6.767;
          let allureMin = Math.floor(allureDec);
          let allureSec = Math.round((allureDec - allureMin) * 60);
          if (allureSec === 60) {
            allureSec = 0;
            allureMin++;
          }
          allure = `${allureMin}:${allureSec.toString().padStart(2, '0')}`;
        }
      }
      
      let formattedTempsTotal = tempsTotal;
      if (tempsTotal && tempsTotal !== '-') {
        const timeStr = String(tempsTotal).trim();
        const timeParts = timeStr.split(':');
        
        if (timeParts.length === 3) {
          // Format typique: mm:ss:ms (ex: 1296:15:00 -> 1296 mins, 15 secs)
          const totalMins = parseInt(timeParts[0], 10);
          const secs = parseInt(timeParts[1], 10);
          const hh = Math.floor(totalMins / 60);
          const mm = totalMins % 60;
          formattedTempsTotal = `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        } else if (timeParts.length === 2) {
          const part0 = parseInt(timeParts[0], 10);
          const part1 = parseInt(timeParts[1], 10);
          if (part0 > 24) {
            const hh = Math.floor(part0 / 60);
            const mm = part0 % 60;
            formattedTempsTotal = `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}:${part1.toString().padStart(2, '0')}`;
          } else {
            formattedTempsTotal = `${part0.toString().padStart(2, '0')}:${part1.toString().padStart(2, '0')}:00`;
          }
        }
      }
      
      const pInfo = participantsData[dossard] || { genre: '', origine: '', club: '' };
      
      results.push({
        dossard,
        nom,
        prenom,
        genre: pInfo.genre,
        origine: pInfo.origine,
        club: pInfo.club,
        statut,
        tours: statut.toLowerCase() === 'dns' ? 'DNS' : tours,
        tempsMoyen,
        tempsTotal: formattedTempsTotal,
        allure
      });
    });
    
    // On trie les résultats: d'abord par nombre de tours (descendant), puis par statut (Non-DNF avant DNF), puis par nom (alphabétique)
    results.sort((a, b) => {
      const toursA = a.tours === 'DNS' ? -1 : a.tours;
      const toursB = b.tours === 'DNS' ? -1 : b.tours;
      
      if (toursA !== toursB) {
        return toursB - toursA;
      }
      
      // Ex aequo: un coureur encore en course (non-DNF) passe avant un DNF
      const isDnfA = a.statut && a.statut.toString().toUpperCase().trim() === 'DNF';
      const isDnfB = b.statut && b.statut.toString().toUpperCase().trim() === 'DNF';
      if (isDnfA && !isDnfB) return 1;
      if (!isDnfA && isDnfB) return -1;
      
      // Ex aequo total: tri alphabétique sur le nom de famille
      return a.nom.toString().localeCompare(b.nom.toString(), 'fr', { sensitivity: 'base' });
    });

    // Attribuer les rangs avec gestion des ex aequo
    let prevTours = null;
    let prevRank = 1;

    results.forEach((r, i) => {
      if (r.tours !== prevTours) {
        prevRank = i + 1; // 1, 2, 2, 4... etc.
        prevTours = r.tours;
      }
      r.rang = prevRank;
    });
    
    return results;
  } catch (error) {
    console.error('Erreur lors du chargement des résultats:', error);
    return [];
  }
}

// Fonction pour afficher les résultats dans un tableau ciblé
function displayResults(results, tbodySelector = '.results-table tbody') {
  const tbody = document.querySelector(tbodySelector);
  if (!tbody) return;
  
  tbody.innerHTML = '';
  
  const flagMap = {
    'france': 'France.webp',
    'valais': 'Valais.png',
    'vaud': 'Vaud.png',
    'genève': 'Geneva.png',
    'geneve': 'Geneva.png',
    'neuchâtel': 'Neuchatel.png',
    'neuchatel': 'Neuchatel.png',
    'fribourg': 'Fribourg.png',
    'berne': 'Berne.png',
    'jura': 'Jura.png',
    'belgique': 'Belgique.png',
    'tessin': 'Tessin.png',
    'suisse': 'Suisse.webp',
    'zurich': 'Zurich.png',
    'zürich': 'Zurich.png'
  };
  
  results.forEach((result, index) => {
    const tr = document.createElement('tr');
    
    // Ajouter les classes pour le podium (uniquement pour format INFINITY)
    if (tbodySelector !== '.results-table-explorer') {
      if (result.rang === 1) tr.classList.add('rank-1');
      else if (result.rang === 2) tr.classList.add('rank-2');
      else if (result.rang === 3) tr.classList.add('rank-3');
    }
    
    // Animation d'entrée progressive
    tr.style.animationDelay = `${index * 0.05}s`;
    
    // Format Genre (H/Homme -> M, F/Femme -> F)
    const genreLet = result.genre.toLowerCase().startsWith('f') ? 'F' : 'M';
    const genreClass = genreLet.toLowerCase();
    
    // Origin / Flag
    let originHtml = result.origine;
    const originKey = result.origine.toLowerCase().trim();
    if (flagMap[originKey]) {
      originHtml = `<img src="../flags/${flagMap[originKey]}" class="flag-icon" alt="${result.origine}" title="${result.origine}" />`;
    }
    
    // Bubble DNF ou rang
    let rankHtml = '';
    if (tbodySelector === '.results-table-explorer') {
      // Pour les explorers: aucun chiffre de position
      rankHtml = '';
    } else {
      rankHtml = result.rang;
    }
    
    const statutValue = result.statut ? result.statut.toString().toUpperCase().trim() : '';

    if (statutValue === 'DNF') {
      rankHtml += ' <span style="background: #ff4444; color: white; padding: 2px 6px; border-radius: 12px; font-size: 0.7em; font-weight: bold; box-shadow: 0 2px 5px rgba(255, 68, 68, 0.4);">DNF</span>';
    } else if (statutValue === 'FINISHER' || (tbodySelector === '.results-table-explorer' && result.tours >= 7)) {
      rankHtml += ' <span style="background: #f7c627; color: white; padding: 2px 6px; border-radius: 12px; font-size: 0.7em; font-weight: bold; box-shadow: 0 2px 5px rgba(76, 175, 80, 0.4);">FINISHER</span>';
    } else if (statutValue === 'DNS' || result.tours === 'DNS') {
      rankHtml += ' <span style="background: #888888; color: white; padding: 2px 6px; border-radius: 12px; font-size: 0.7em; font-weight: bold; box-shadow: 0 2px 5px rgba(136, 136, 136, 0.4);">DNS</span>';
    }
    
    tr.innerHTML = `
      <td class="rank">${rankHtml}</td>
      <td>${result.nom}</td>
      <td>${result.prenom}</td>
      <td><span class="gender-badge gender-${genreClass}">${genreLet}</span></td>
      <td>${originHtml}</td>
      <td>${result.club}</td>
      <td>${result.dossard}</td>
      <td>${result.tours}</td>
      <td>${result.tempsMoyen}</td>
      <td>${result.tempsTotal}</td>
      <td>${result.allure}</td>
    `;
    
    tbody.appendChild(tr);
  });
  
  // Mettre à jour les stats et le graphique sont maintenant gérés globalement dans loadAndDisplay
}

// Fonction pour mettre à jour les statistiques
function updateStats(infinityResults, explorerResults = []) {
  const allResults = [...infinityResults, ...explorerResults];
  const maxLaps = Math.max(...infinityResults.map(r => typeof r.tours === 'number' ? r.tours : 0));
  const totalLaps = allResults.reduce((sum, r) => sum + (typeof r.tours === 'number' ? r.tours : 0), 0);
  const totalDistance = totalLaps * 6.706; // 6.706 km par boucle Backyard
  
  // Mettre à jour le graphique si présent
  if (typeof updateChart === 'function') {
    updateChart(infinityResults, explorerResults);
  }
  
  // Afficher les stats
  const statDistance = document.getElementById('stat-distance');
  const statDuration = document.getElementById('stat-duration');
  
  if (statDistance) {
    statDistance.textContent = `${totalDistance.toFixed(2)} km`;
  }
  
  if (statDuration) {
    statDuration.textContent = `${maxLaps} heures`;
  }
}

// Fonction pour mettre à jour le graphique
function updateChart(infinityResults, explorerResults = []) {
  // Compter le nombre de personnes par boucle
  const lapsCount = {};
  
  // Le graphique ne doit afficher que les résultats du format INFINITY
  infinityResults.forEach(result => {
    const laps = result.tours === 'DNS' ? '0' : String(result.tours);
    lapsCount[laps] = (lapsCount[laps] || 0) + 1;
  });
  
  // S'assurer qu'on affiche bien de 0 au max pour que le graph soit continu
  const maxLapsInGraph = Math.max(0, ...Object.keys(lapsCount).map(Number));
  
  // Mettre à jour le graphique Chart.js si disponible
  if (window.lapsChart) {
    const labels = [];
    const data = [];
    
    for (let i = 0; i <= maxLapsInGraph; i++) {
        labels.push(i.toString());
        data.push(lapsCount[i] || 0);
    }
    
    window.lapsChart.data.labels = labels;
    window.lapsChart.data.datasets[0].data = data;
    window.lapsChart.update();
  }
}

// Fonction pour rafraîchir automatiquement les résultats
function startAutoRefresh(intervalSeconds = 30) {
  // Charger immédiatement
  loadAndDisplay();
  
  // Puis rafraîchir toutes les X secondes
  setInterval(loadAndDisplay, intervalSeconds * 1000);
  
  console.log(`🔄 Rafraîchissement automatique activé (toutes les ${intervalSeconds}s)`);
}

// Fonction principale
async function loadAndDisplay() {
  try {
    const [infinityResults, explorerResults] = await Promise.all([
      loadLiveResults(SHEET_NAME),
      loadLiveResults(SHEET_NAME_EXPLORER)
    ]);

  // Afficher INFINITY (principal)
  if (infinityResults.length > 0) {
    displayResults(infinityResults, '.results-table tbody');
    const loading = document.getElementById('loading');
    const table = document.querySelector('.results-table');
    if (loading && table) {
      loading.style.display = 'none';
      table.style.display = 'block';
    }
    console.log(`✅ ${infinityResults.length} résultats (INFINITY)`);
  }

  // Afficher EXPLORER (second sheet)
  if (explorerResults.length > 0) {
    displayResults(explorerResults, '.results-table-explorer');
    const loadingEx = document.getElementById('loading-explorer');
    const tableEx = document.getElementById('explorer-table');
    if (loadingEx && tableEx) {
      loadingEx.style.display = 'none';
      tableEx.style.display = 'block';
    }
    console.log(`✅ ${explorerResults.length} résultats (EXPLORER)`);
  }
  
  // A la fin de tout le chargement, on met à jour les stats globales avec les deux listes de participants
  if (typeof updateStats === 'function') {
    updateStats(infinityResults || [], explorerResults || []);
  }

  } catch (error) {
    console.error('❌ Erreur lors du chargement des résultats:', error);
  }
}

// Indicateur de dernière mise à jour
function showLastUpdate() {
  const updateTime = document.getElementById('last-update');
  if (updateTime) {
    const now = new Date();
    updateTime.textContent = `Dernière mise à jour : ${now.toLocaleTimeString('fr-FR')}`;
  }
}

// Export pour utilisation
window.LiveResults = {
  load: loadAndDisplay,
  startAutoRefresh: startAutoRefresh,
  showLastUpdate: showLastUpdate
};
