# Stánek 05 · CONTSYSTEM Group

Interaktivní 3D vizualizace výstavního stánku **Hala 4C, stánek 05**, plocha **5 × 10 m**, před vstupem do haly 7 (PVA EXPO PRAHA).

Rozmístění vychází z náčrtu `CONTSYSTEM_Exponáty na ploše 5x10m`. Rozměry strojů jsou z přiložených výkresů:

- **Goupil G6 + COMET** — 5127 × 1974 × 2381 mm, s roztaženými podpěrami šířka 2988 mm (v zadání obálka 5,2 × 3 m), na půdorysu šikmo.
- **X4-14, FOTON** — Ford Ranger single cab 4×4 XL, 5277 × 1860 mm, podpěry 2910 mm, složená výška 2800 mm (obálka 5,3 × 3 m). Koš 120 kg, pracovní výška 14 m; na stánku je složená poloha.
- Kulatý stůl Ø 80 cm a 3 kovové židle, pult 100 × 50 cm s policí a 2 barové židle, péřové vlajky CONTSYSTEM a COMET 3,80 × 0,80 m.
- Europaleta 1200 × 800 × 144 mm a na ní jeřábové paletové vidle VALLY 2000-600 (vidle 1148 × 100 × 40 mm).

Hala za stánkem odpovídá pohledu z Matterportu u dveří HALA 7 / HALL 7. Stánek je posunutý k čáře těsně před dveřmi a blíž k zadní stěně. Dveře jsou dvoukřídlé, světlost 1,80 × 2,10 m, výška haly ke vazníkům je 9,2 m. Samotný sken Matterportu se do scény nevkládá (vyžaduje jejich SDK). Odkaz je v panelu: [my.matterport.com/show/?m=MTeqx1io6Kr](https://my.matterport.com/show/?m=MTeqx1io6Kr).

U vybraného stroje jdou vysouvat podpěry a zvedat plošina. U X4-14 je plné zvednutí pracovní výška 14 m.

## Ovládání

- Tažení myší jen otáčí pohled. Objekt se vybere až krátkým kliknutím. Najetí ho obkreslí bíle, výběr modře.
- Nad vybraným objektem je jedno tlačítko. Klik přepíná **Posun** a **Otáčení**, tažení tlačítka objekt posune nebo otočí. U strojů jsou tam i podpěry a plošina.
- Souřadnice: **X** 0–10 m zleva doprava, **Z** 0 u vstupu do haly 7 a 5 m směrem do uličky. **0°** míří do uličky.
- Šipky posouvají výběr, **Q / E** otáčí, **Shift** je hrubší krok. **G** posun, **R** otáčení, **H** schová seznam. Seznam vlevo je průhledný a jde skrýt.
- Najetí v levém seznamu zvýrazní objekt ve scéně (a naopak).
- **Konfigurace** v panelu ukládá pojmenované stavy (rozmístění + stroje + poznámka) do SQLite na serveru. Kdokoli může uložit, načíst, přepsat i smazat. Lokálně zůstává i `localStorage` a Export JSON.
- Figurína 175 cm je jen měřítko, v zadání není.

> API `/api/configs` funguje při `npm run dev` / `npm start` / Docker. Statický export pro GitHub Pages API nemá.

## Spuštění

```bash
npm install
npm run dev
```

Vývojový server poslouchá na [http://127.0.0.1:43123](http://127.0.0.1:43123).

## Docker (server-main / zakazky.contsystem.cz)

Produkce: [https://zakazky.contsystem.cz/apps/konfigurator-stanku/](https://zakazky.contsystem.cz/apps/konfigurator-stanku/)  
Next `basePath` `/apps/konfigurator-stanku`, Traefik PathPrefix (síť `appwrite`), SQLite ve volume `booth-data`.

Na **server-main** (ARM — buildovat tam, ne na notebooku):

```bash
# z notebooku
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude data --exclude .git \
  ./ ubuntu@92.5.8.24:~/contsystem/konfigurator-stanku/

ssh -i ~/github/server_main.key ubuntu@92.5.8.24 \
  'cd ~/contsystem/konfigurator-stanku && docker compose up -d --build'
```

Ověření: `curl -sI https://zakazky.contsystem.cz/apps/konfigurator-stanku/`

## GitHub Pages

Push na `main` spustí workflow `.github/workflows/pages.yml`. Ten sestaví statický export a publikuje ho na GitHub Pages (bez API konfigurací). U projektového webu je adresa `https://<účet>.github.io/<repo>/`. V nastavení repozitáře je potřeba Pages zdroj **GitHub Actions**.
