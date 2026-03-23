const API_URL = "https://crm.skch.cz/ajax0/procedure.php";

let vypiteNapoje = {};

window.onload = function() {
    nactiUzivatele();
    nactiNapoje();
};

// --- STAŽENÍ A VYKRESLENÍ UŽIVATELŮ ---
function nactiUzivatele() {
    fetch(API_URL + "?cmd=getPeopleList")
        .then(response => response.json())
        .then(data => {
            const select = document.getElementById("userSelect");
            select.innerHTML = '<option value="">-- Vyberte uživatele --</option>';
            const posledniUzivatel = localStorage.getItem("lastUser") || prectiCookie("lastUser");

            let uzivatelePole = Array.isArray(data) ? data : Object.values(data);

            uzivatelePole.forEach(user => {
                let id = user.ID;
                let jmeno = user.name;

                if (typeof user === 'string') {
                    id = user; jmeno = user;
                }

                let option = document.createElement("option");
                option.text = jmeno;
                option.value = id;

                if (id == posledniUzivatel) {
                    option.selected = true;
                }
                select.appendChild(option);
            });

            select.addEventListener("change", function() {
                ulozUzivatele(this.value);
            });
        })
        .catch(error => console.error("Chyba při načítání uživatelů:", error));
}

// --- STAŽENÍ A VYKRESLENÍ NÁPOJŮ --
function nactiNapoje() {
    fetch(API_URL + "?cmd=getTypesList")
        .then(response => response.json())
        .then(data => {
            const kontejner = document.getElementById("drinksContainer");
            kontejner.innerHTML = ""; 

            let napojePole = Array.isArray(data) ? data : Object.values(data);

            napojePole.forEach(drink => {
                let nazev = drink.type || drink.nazev || drink.name || Object.values(drink)[1] || Object.values(drink)[0]; 
                
                if (typeof drink === 'string') nazev = drink;

                vypiteNapoje[nazev] = 0;

                let div = document.createElement("div");
                div.className = "drink-item";
                div.innerHTML = `
                    <span class="drink-name">${nazev}</span>
                    <div class="controls">
                        <button class="btn-krok" onclick="zmenPocet('${nazev}', -1)">-</button>
                        <span class="drink-count" id="count-${nazev}">0</span>
                        <button class="btn-krok" onclick="zmenPocet('${nazev}', 1)">+</button>
                    </div>
                `;
                kontejner.appendChild(div);
            });
        })
        .catch(error => console.error("Chyba při načítání nápojů:", error));
}

// --- LOGIKA TLAČÍTEK ---
function zmenPocet(nazevNapoje, zmena) {
    let novyPocet = vypiteNapoje[nazevNapoje] + zmena;
    if (novyPocet < 0) novyPocet = 0;
    vypiteNapoje[nazevNapoje] = novyPocet;
    document.getElementById(`count-${nazevNapoje}`).innerText = novyPocet;
}

// --- PAMATOVÁNÍ UŽIVATELE ---
function ulozUzivatele(userId) {
    localStorage.setItem("lastUser", userId);
    document.cookie = `lastUser=${userId}; max-age=${30*24*60*60}; path=/`;
}

function prectiCookie(hledaneJmeno) {
    let vsecnyCookies = document.cookie.split("; ");
    for (let i = 0; i < vsecnyCookies.length; i++) {
        let jednaCookie = vsecnyCookies[i].split("=");
        let jmeno = jednaCookie[0];
        let hodnota = jednaCookie[1];
        
        if (jmeno === hledaneJmeno) {
            return hodnota;
        }
    }
    return null;
}

// --- ODESLÁNÍ DAT ---
function odeslatData() {
    const vybranyUzivatel = document.getElementById("userSelect").value;
    const statusText = document.getElementById("statusMessage");

    if (!vybranyUzivatel) {
        statusText.style.color = "red";
        statusText.innerText = "Musíš vybrat uživatele!";
        return;
    }

    let poleNapoju = [];
    for (let typ in vypiteNapoje) {
        let pocet = vypiteNapoje[typ];
        poleNapoju.push({ "type": typ, "value": pocet });
    }

    const odesilanaData = {
        "user": vybranyUzivatel,
        "drinks": poleNapoju
    };

    // --- KONTROLA INTERNETU ---
    if (!navigator.onLine) {
        ulozOffline(odesilanaData);
        return;
    }

    statusText.style.color = "blue";
    statusText.innerText = "Odesílám...";

    fetch(API_URL + "?cmd=saveDrinks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(odesilanaData)
    })
    .then(response => response.text()) 
    .then(data => {
        statusText.style.color = "green";
        statusText.innerText = "☕ Úspěšně uloženo!";
        for (let klic in vypiteNapoje) {
            vypiteNapoje[klic] = 0;
            document.getElementById(`count-${klic}`).innerText = 0;
        }
    })
    .catch(error => {
        console.error("Chyba:", error);
        ulozOffline(odesilanaData);
    });
}

// --- OFFLINE LOGIKA ---

window.addEventListener('online', synchronizujData);

window.addEventListener('load', synchronizujData);

function ulozOffline(data) {
    let neodeslane = JSON.parse(localStorage.getItem("offlineKaficka")) || [];
    
    neodeslane.push(data); 
    
    localStorage.setItem("offlineKaficka", JSON.stringify(neodeslane));

    const statusText = document.getElementById("statusMessage");
    statusText.style.color = "orange";
    statusText.innerText = "Jsi offline! Uloženo do paměti. Odešle se to samo později.";

    for (let klic in vypiteNapoje) {
        vypiteNapoje[klic] = 0;
        document.getElementById(`count-${klic}`).innerText = 0;
    }
}

function synchronizujData() {
    let neodeslane = JSON.parse(localStorage.getItem("offlineKaficka")) || [];
    if (neodeslane.length === 0) return;

    const statusText = document.getElementById("statusMessage");
    statusText.style.color = "blue";
    statusText.innerText = "Připojeno! Synchronizuji stará data...";

    neodeslane.forEach((zaznam, index) => {
        fetch(API_URL + "?cmd=saveDrinks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(zaznam)
        })
        .then(() => {
            let aktualniNeodeslane = JSON.parse(localStorage.getItem("offlineKaficka")) || [];
            aktualniNeodeslane.splice(index, 1);
            localStorage.setItem("offlineKaficka", JSON.stringify(aktualniNeodeslane));
            
            statusText.style.color = "green";
            statusText.innerText = "Offline data byla odeslána!";
        })
        .catch(err => console.error("Synchronizace selhala", err));
    });
}