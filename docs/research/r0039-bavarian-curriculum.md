# r0039 research(education): Webentwicklung an bayerischen Schulen

- **Status:** Done
- **Date:** 2026-12-30

## Kurzfassung

.16 passt zu einseitigen HTML- und CSS-Aufgaben im bayerischen LehrplanPLUS, besonders zum Webdesign-Wahlmodul der Realschule (IT 2.8.4) und zu IdiG 3.1 an Mittel- und den untersuchten Förderschulen. [Acht Beispiele](#acht-beispiele-zum-ausprobieren) zeigen den Einsatz: vom CSS-Agenturauftrag und Mini-Reiseführer bis zum Zinseszinsrechner für FOS und BOS. Jedes Beispiel hat einen Link zur Aufgabe mit Startgerüst und einen zur Beispiellösung. In den untersuchten Programmierbereichen an FOS und BOS ist JavaScript eine mögliche Unterrichtssprache. Die HTML-/CSS-Module setzen es nicht voraus.

## Fazit

Die Live-Vorschau zeigt, was Änderungen am Quelltext bewirken. Für mehrere verknüpfte Seiten, einen visuellen Editor, ein CMS oder echten Client-Server-Austausch braucht es weitere Werkzeuge. JPEG- und SVG-Anhänge könnten helfen, Bildpfade aus Vorlagen zu übernehmen und Abgaben mit Bildern weiterzugeben. Eine wählbare deutsche Oberfläche könnte den Einstieg und die Abgabe erleichtern. Beide Vorschläge sind im Unterricht noch nicht erprobt.

## Empfehlung

Mit dem [Mini-Reiseführer](#mini-reiseführer-sprungmarken-und-quellen) einen kleinen Unterrichtsversuch starten: Vorlage teilen, die deutschsprachige Aufgabe über **View source** öffnen und den Dot als HTML-Datei oder Link im schulischen Lernmanagementsystem abgeben. Bei einem Vergleich der englischen und einer deutschen Oberfläche prüfen, ob Lernende die README finden, den Dot richtig benennen und ihn ohne Rückfrage abgeben können. Bildanhänge getrennt erproben: Relative Bildpfade sollten im Export erhalten bleiben und die Bilder auf einem zweiten Gerät offline angezeigt werden.

## Wofür eignet sich .16?

.16 (dotsixteen) eignet sich besonders für Aufgaben, bei denen eine einzelne Webseite entsteht und die Wirkung ihres Quellcodes im Mittelpunkt steht. Anders sieht es aus, wenn Lernende mehrere verknüpfte Dateien abgeben, einen visuellen Editor oder ein CMS einsetzen oder den Austausch zwischen Client und Server nachweisen sollen.

*Direkt geeignet*

### HTML und CSS schreiben

Gute Einstiegspunkte sind IT 2.8.4 an der Realschule und IdiG 3.1 an der Mittelschule sowie in den entsprechenden Förderschullehrplänen. In der Live-Vorschau wird der Unterschied zwischen Struktur und Gestaltung sichtbar.

*Je nach Aufgabe*

### Verweise modellieren und Interaktion ergänzen

Sprungmarken veranschaulichen einen Verweisgraphen. Mit JavaScript im Browser lassen sich Ereignisse oder Algorithmen vermitteln. Der Quelltexteditor ersetzt keinen WYSIWYG-Editor, Projektordner oder Netzwerkversuch.

*Lehrplanbefund*

### JavaScript ist eine mögliche Wahl

In den untersuchten FOS-/BOS-Programmierbereichen ist JavaScript eine von mehreren ausdrücklich genannten Sprachen. Die untersuchten HTML-/CSS-Module setzen es nicht voraus; eine DOM-Übung ist dort eine Erweiterung.

## Lehrplan nach Schulart

Die mittlere Spalte fasst offizielle Kompetenzerwartungen und Beispiele zusammen. Rechts steht die Einschätzung zur Eignung von .16. Die Zeitangaben stammen aus dem Lehrplan und beziehen sich auf die jeweiligen Lernbereiche.

| Schulart und Lernbereich | Was die Lernenden tun sollen | Was .16 abdecken kann |
| --- | --- | --- |
| Realschule<br>IT 2.8.4 · ca. 14 Std. [1](#s1) | *Webdesign* ist ein Wahlmodul im modularen IT-Unterricht der Jahrgangsstufen 5–10. Lernende entwerfen eine Seite, strukturieren Inhalte und binden Objekte und Links mit HTML ein. Mit CSS setzen sie Selektoren, Eigenschaften und Werte ein. Barrierefreiheit, Bedienbarkeit und unterschiedliche Geräte gehören dazu. | **Direkt für eine Seite geeignet.** Gut für semantisches HTML, Formulare ohne echte Übermittlung, CSS und den Vergleich verschiedener Breiten. Standardkonformität, Barrierefreiheit und Browserkompatibilität müssen gesondert geprüft werden. |
| Mittelschule<br>IdiG 3.1 / 3.2 · ab Jgst. 7 [2](#s2) | Das Wahlfach für R und M (Jgst. 7–10) behandelt Auszeichnungssprachen wie HTML, interne und externe Links, Sprungmarken, Medien, einheitliche CSS-Gestaltung sowie Quellenangaben und Rechte. 3.2 ergänzt Entwurf, Werkzeugwahl und einfache dateibasierte CMS. | **Direkt für 3.1, teilweise für 3.2.** Eine Seite kann ihre eigenen Abschnitte und externe Seiten verlinken. Für CMS-Arbeit braucht es ein CMS; für Verweise zwischen selbst erstellten Seiten eignet sich ein Projektordner. |
| Förderschule<br>IdiG 3.1 / 3.2 · ab Jgst. 7 [3](#s3) | Entsprechende Wahlfachabschnitte gibt es für Sehen, Hören, Sprache, körperliche und motorische Entwicklung sowie emotionale und soziale Entwicklung. Der Lehrplan für Sehen verweist beim HTML-/CSS-Abschnitt ausdrücklich auf die Mittelschule. | **Für Quelltextaufgaben geeignet; Zugänglichkeit prüfen.** Native Textfelder und Tastaturbedienung sind eine gute Grundlage. Hilfsmittel, Browser, Zoom und Tastaturabläufe mit den Lernenden erproben und bei Bedarf eine lineare Text- oder Dateiversion anbieten. Der Befund gilt für die genannten Förderschwerpunkte. |
| Gymnasium<br>NT 7 · 2.1 · ca. 8 Std. [4](#s4) | Hypertext als Knoten, Kanten und Verweise analysieren und modellieren; eine vernetzte Struktur mit einem geeigneten Werkzeug erstellen (genannt wird ein WYSIWYG-Editor). Quellen bewerten, Urheberrecht und Zitierregeln beachten. | **Begleitübung.** An Sprungmarken zeigen, wie `href` eine Kante darstellt; den Graphen zusätzlich zeichnen. Für das veröffentlichte Klassenbuch einen visuellen Editor und mehrere Dateien verwenden. |
| Gymnasium<br>Informatik 11 · LB 3 · ca. 9–10 Std. [5](#s5) | HTML steht mit Browser und Cookies im Kontext des WWW. Themen sind Adressierung, Schichten, Protokolle und das Zusammenspiel von Client und Server. Im NTG kommt die Implementierung eines einfachen Clients hinzu, etwa zum Abruf einer Webseite; im untersuchten spät beginnenden Lehrplan steht diese Anforderung nicht. | **Demonstration der Browserseite.** Für echte Anfragen, Header, Cookies und Protokollverhalten braucht es Entwicklerwerkzeuge und einen passenden Client-Server-Aufbau. Eine simulierte Antwort weist keinen echten Austausch nach. |
| Fachoberschule / Berufsoberschule<br>Informatik 12–13 [6](#s6) | Die untersuchten technischen Wahlpflichtbereiche in Jgst. 12 (ca. 24 Std.) behandeln Modellierung, Datentypen, Ein-/Ausgabe, Kontrollstrukturen, Kommentare und Testfälle. Die optionale OOP (in Jgst. 12 ca. 16 Std.) umfasst Klassendiagramme, Instanzen und Vererbung. JavaScript ist eine Beispielsprache; die Suche ergab auch optionale Bereiche in Jgst. 13. | **Gut bei JavaScript als Unterrichtssprache.** Einen kleinen Algorithmus oder eine Klassenübung ausführen und Modell, Quelltext und Tests bewerten. Für Python, Java, Kommandozeilenprogramme oder Projekte mit mehreren Dateien eine andere Umgebung wählen. |
| FOS / BOS<br>KIWI 12 (W, IW) · ca. 32 Std.; FOS Medien 12 (G) · ca. 12 Std. [7](#s7) | Benutzerfreundliche und barrierefreie Webseiten oder Webanwendungen sind ein möglicher KIWI-Projektkontext, mit Analyse, Umsetzung, Test, Evaluation und Projektmanagement. FOS Medien behandelt Interaktion, Navigation, Barrierefreiheit, Screendesign und Datenaufbereitung; HTML-Seiten sind ein mögliches Ausgabeformat. | **Gut für einen Frontend-Prototyp.** Aufgabenbrief, Storyboard, Beobachtungen zur Bedienbarkeit und Testfälle ergänzen. Für dauerhafte Datenhaltung, mehrere Dateien, gemeinsame Entwicklung oder Veröffentlichung braucht es weitere Werkzeuge. |
| Wirtschaftsschule [8](#s8) | Der untersuchte Lehrplan Digitale Bildung 6 umfasst Dokumente, Präsentationen und Recherche. Das Fachprofil E-Commerce betrachtet Onlinehandel wirtschaftlich, rechtlich und digital. In diesen Quellen fand sich keine Pflicht zu HTML, CSS oder JavaScript. | **Optionale Demonstration.** Eine fiktive Produktseite als Gesprächsanlass für Verständlichkeit und Bedienbarkeit. Die wirtschaftlichen und rechtlichen Kompetenzen sowie der Einsatz einer Shopplattform sind gesondert zu prüfen. |
| Grundschule [9](#s9) | Das übergreifende Ziel Medienbildung/Digitale Bildung betrifft den verantwortlichen Umgang mit Medien und deren Bewertung. Die gezielte Suche ergab keinen Grundschul-Lernbereich zum Schreiben von Webseiten. | **Optionale Vorführung durch die Lehrkraft.** Eine Überschrift oder Farbe ändern, um zu zeigen, dass digitale Inhalte gestaltet werden können. Aus den geprüften Quellen ergibt sich keine Pflicht zum Schreiben von Webcode. |
| Berufsschule<br>Fachinformatik, Anwendungsentwicklung · Jgst. 12 [10](#s10) | Die ISB-Richtlinie nennt Benutzerschnittstellen (LF 10a), Anwendungsfunktionalität (11a) und ein Kundenprojekt (12a). Die Lernfelder behandeln Geräteanforderungen, Module, Tests und Übergabe, ohne die drei Websprachen vorzuschreiben. | **Für die Prototypenphase.** Ideen für Benutzeroberflächen vergleichen. Für modulare Umsetzung, Datenquellen, Teamarbeit, automatisierte Tests und Übergabe die Projektwerkzeuge einsetzen. |

## Vom Arbeitsblatt zum Editor

Zwei offizielle illustrierende Aufgaben zeigen, welche Lernziele sich übertragen lassen und wo sich die praktische Umsetzung unterscheidet.

*Offizielles Beispiel · Realschule*

### Eine Agentur-Webseite gestalten

Bei [Gestaltung einer Webseite mit CSS](#s11) (1–2 Doppelstunden) entpacken die Lernenden ein ZIP-Archiv, analysieren die HTML-Vorlage und den Designentwurf, zeichnen ein Objektdiagramm und bearbeiten `entwurf.css`. JavaScript ist dafür nicht nötig.

**In .16:** HTML- und CSS-Felder vorbereiten und Verweise auf lokale Dateien bei Bedarf ersetzen. Diagramm und Designentwurf bleiben außerhalb des Dots. Sind die zwei verknüpften Dateien Teil der Abgabe, bleibt es beim ursprünglichen Dateiablauf. [Angepasstes Beispiel ausprobieren](#agenturauftrag-css-zum-entwurf).

*Offizielles Beispiel · Gymnasium*

### Ein Klassenbuch verlinken

Bei [Erstellen einer Hypertextstruktur – Klassenbuch](#s12) verknüpfen die Lernenden eigene Profilseiten mit Text und Bild in einem WYSIWYG-Editor. Die Aufgabe bezeichnet eine vorgegebene CSS-Datei ausdrücklich als optionalen Inhalt über den Lehrplan der 7. Jahrgangsstufe hinaus.

**In .16:** Denselben Graphen mit fiktiven Profilen als Abschnitten und Verweisen wie `href="#profil-a"` zeigen. So lassen sich Knoten und Kanten erklären. Die einzelnen Dateien und die Arbeit im visuellen Editor gehören zur Originalaufgabe. [Einseitiges Klassenbuch ausprobieren](#klassenbuch-von-a-nach-b).

*Eigener Übungsvorschlag*

### Tag der offenen Tür

1. **HTML:** Schreib eine Überschrift und zwei Programmpunkte mit Uhrzeit. Setz oben einen Link, der zum Programm springt. Füge ein Bild hinzu und schreib darunter, woher es kommt.
2. **CSS:** Gib beiden Programmpunkten dieselbe Schriftfarbe. Mach die Vorschau schmal und dann wieder breit. Kannst du alles lesen? Probier den Link auch mit der Tab-Taste und Enter aus.
3. **Wenn du schon JavaScript kennst:** Bau einen Knopf, der das Programm beim ersten Klick zeigt und beim zweiten wieder versteckt. Probier das mit der Maus und mit der Tastatur aus.

Für den Programmierschwerpunkt an FOS und BOS eignet sich der [Zinseszinsrechner](#zinseszins-modell-schleife-und-testfälle) besser: Dort stehen Algorithmus und Testfälle im Vordergrund.

## Acht Beispiele zum Ausprobieren

Der erste Link öffnet die Aufgabenstellung in `README.md` mit einem kleinen Startgerüst. Der zweite öffnet die Beispiellösung. Zeigt .16 zunächst nur das Ergebnis, wähle **View source** für Code und README. Zeichnungen, Tests und Arbeit in anderen Werkzeugen gehören weiterhin zu den jeweiligen Aufgaben.

Klick vor der Abgabe auf den Titel deines Dots. Schreib deinen Namen, deine Klasse oder deinen Kurs und den Namen der Aufgabe hinein. Beispiel: **Alex Muster – 7b – Mini-Reiseführer**. Gib deinen Dot nur dort ab, wo deine Lehrkraft ihn einsammelt.

### Agenturauftrag: CSS zum Entwurf

*01 · Realschule IT 2.8.4 · Nach offizieller Aufgabe*

[Aufgabe in .16 öffnen][aufgabe-1] · [Beispiellösung in .16 öffnen][loesung-1]

1. Schau dir die Seite der Radwerkstatt an. Zeichne einen Kasten für die ganze Seite (body) und darunter je einen für Kopf, Menü, Inhalt und Fuß.
2. Schreib nur ins CSS-Feld. Ändere Farben und Abstände, bis die Seite so aussieht wie auf der Skizze deiner Lehrkraft. Lass das HTML so, wie es ist.
3. Fahr mit der Maus über den Menülink. Drück danach Tab, bis du den Link mit der Tastatur ausgewählt hast. Siehst du bei beidem eine Veränderung?

**Kurzglossar**

- **body:** Der sichtbare Inhalt der HTML-Seite steht hier.
- **CSS:** Regeln für Farben, Abstände und anderes Aussehen.

### Mini-Reiseführer: Sprungmarken und Quellen

*02 · Mittelschule / Förderschule IdiG 3.1 · Übungsvorschlag*

[Aufgabe in .16 öffnen][aufgabe-2] · [Beispiellösung in .16 öffnen][loesung-2]

1. Im Reiseführer gibt es schon das Ufer. Ergänze einen zweiten Ort, zum Beispiel eine Brücke. Gib dem neuen Abschnitt eine eigene ID, also einen kurzen Namen im Code.
2. Schreib oben einen zweiten Link, der zu deinem neuen Abschnitt springt. Schau beim vorhandenen Link „Zum Ufer“ nach, wie das geht.
3. Füge ein Bild hinzu. Schreib darunter, was man sieht und von wem das Bild ist. Wenn du es selbst gemacht hast, schreib das dazu.
4. Probier beide Links mit Tab und Enter aus. Landest du jeweils am richtigen Ort?

**Kurzglossar**

- **ID:** Ein Name, der auf der Seite nur einmal vorkommt.
- **Sprungmarke:** Ein Link mit #ufer springt zur ID ufer.

### Schulnews: eine Vorlage, zwei Meldungen

*03 · Mittelschule / Förderschule IdiG 3.2 · Übungsvorschlag*

[Aufgabe in .16 öffnen][aufgabe-3] · [Beispiellösung in .16 öffnen][loesung-3]

1. Auf der Seite stehen zwei Schulmeldungen. Gib beiden im HTML dieselbe Klasse, zum Beispiel meldung. Eine Klasse ist ein Name, den mehrere Elemente teilen können.
2. Schreib eine CSS-Regel für diese Klasse. Gib beiden Meldungen damit denselben Hintergrund und etwas Platz um den Text.
3. Wenn deine Lehrkraft euch ein CMS zeigt, ändere dort den Text einer Meldung, ohne ihr Aussehen zu ändern. Was musstest du dort anders machen als im Dot? Gib die Dateien aus dem CMS extra ab.

**Kurzglossar**

- **CSS-Klasse:** Ein Name für Elemente, die gleich aussehen sollen.
- **CMS:** Ein Werkzeug, mit dem du Inhalte einer Webseite ändern kannst.

### Klassenbuch: Von A nach B

*04 · Gymnasium NT 7 · Begleitung zur offiziellen Aufgabe*

[Aufgabe in .16 öffnen][aufgabe-4] · [Beispiellösung in .16 öffnen][loesung-4]

1. Klick im Klassenbuch auf die Links. Finde heraus, wie du von der Übersicht zu Ida und Levi kommst.
2. Zeichne drei Kästchen: Übersicht, Ida und Levi. Zeichne für jeden Link einen Pfeil dorthin, wo er dich hinführt.
3. Bei Levi fehlt der Weg zurück zur Übersicht. Ergänze den Link, probier ihn aus und zeichne den neuen Pfeil dazu.

**Kurzglossar**

- **Knoten und Kante:** Kästchen und Pfeile in deiner Zeichnung.

### Fahrplanauskunft: Client und Server

*05 · Gymnasium Informatik 11 · Übungsvorschlag*

[Aufgabe in .16 öffnen][aufgabe-5] · [Beispiellösung in .16 öffnen][loesung-5]

1. Stell dir vor, die Seite fragt: „Wann fährt der nächste Bus am Markt?“ Schreib auf, welche Antwort der Fahrplandienst geben könnte.
2. Ergänze JavaScript: Beim Klick auf „Abfahrten anfragen“ sollen eine Anfrage mit GET, der Status „200 OK“ für eine gelungene Anfrage und die Abfahrtszeit erscheinen. Schreib die Antwort selbst in den Code. Hier wird nichts übers Internet geschickt.
3. Wenn deine Lehrkraft euch eine Adresse für den Netzwerkversuch gibt, probier eine echte Anfrage aus. Vergleiche sie mit deinem Beispiel: Was wurde gefragt, hat es geklappt und welche Daten kamen zurück?

**Kurzglossar**

- **Client und Server:** Der Client fragt, der Server antwortet.
- **GET / 200 OK:** GET ruft Daten ab. 200 OK heißt: Es hat geklappt.

### Zinseszins: Modell, Schleife und Testfälle

*06 · FOS / BOS Informatik 12 · Übungsvorschlag*

[Aufgabe in .16 öffnen][aufgabe-6] · [Beispiellösung in .16 öffnen][loesung-6]

1. Starte mit 100 € und rechne von Hand aus, was nach einem Jahr bei 5 % Zinsen auf dem Konto liegt. Im nächsten Jahr gibt es auch Zinsen auf die Zinsen vom ersten Jahr. Zeichne die Rechenschritte mit Kästchen und Pfeilen.
2. Ergänze JavaScript. Wenn jemand auf „Berechnen“ klickt, soll das Programm die Rechnung einmal pro Jahr wiederholen und den Betrag am Ende anzeigen.
3. Teste mit 100 € und 5 %: Nach zwei Jahren sollen 110,25 € erscheinen, nach null Jahren 100,00 €. 1,5 Jahre soll das Formular nicht annehmen.
4. Gib deinen Dot, deine Zeichnung und eine kurze Tabelle ab: Was hast du erwartet? Was ist passiert?

**Kurzglossar**

- **Zinseszins:** Zinsen auf Zinsen, die schon auf dem Konto liegen.
- **Schleife:** Wiederholt einen Rechenschritt, hier einmal pro Jahr.

### Sparschwein: Zwei Objekte, eigener Zustand

*07 · FOS / BOS optionale OOP · Übungsvorschlag*

[Aufgabe in .16 öffnen][aufgabe-7] · [Beispiellösung in .16 öffnen][loesung-7]

1. Zeichne einen Bauplan für ein Sparschwein: Es merkt sich sein Guthaben und kann einen Euro dazuzählen. So einen Bauplan nennt man in JavaScript eine Klasse.
2. Bau nach diesem Plan zwei Sparschweine: A und B. Jeder Knopf soll genau einen Euro ins passende Schwein legen.
3. Rate zuerst: Wie viel ist in A und B, wenn du zweimal A und einmal B drückst? Probier es aus und notiere die beiden Beträge nach jedem Klick.
4. Erweitere den Bauplan für B um ein Sparziel und zeig es auf der Seite an. Der erweiterte Bauplan heißt Unterklasse. Gib deinen Dot, die Zeichnung und die notierten Beträge ab.

**Kurzglossar**

- **Klasse:** Der Bauplan für ein Sparschwein.
- **Unterklasse:** Ein Bauplan mit etwas Extra, hier einem Sparziel.

### Katalog: Kategorien filtern

*08 · KIWI 12 / FOS Medien · Prototypvorschlag*

[Aufgabe in .16 öffnen][aufgabe-8] · [Beispiellösung in .16 öffnen][loesung-8]

1. Die Tauschbörse hat Bücher und Spiele. Mach die Auswahl funktionsfähig: Wer „Spiele“ auswählt, soll nur Spiele sehen. Bei „Alle“ sollen alle Angebote zurückkommen.
2. Zeig über der Liste an, wie viele Angebote gerade zu sehen sind. Teste alle drei Einstellungen: „Alle“, „Bücher“ und „Spiele“.
3. Bitte jemanden, das Schachspiel nur mit der Tastatur zu finden. Wo musste die Person überlegen oder nachfragen? Schreib das auf und verbessere danach zum Beispiel die Beschriftung der Auswahl.

**Kurzglossar**

- **Filter:** Zeigt nur die gewählte Gruppe, etwa Spiele.

*Vertiefung · mögliche Erweiterung*

## Würden JPEG- und SVG-Anhänge helfen?

**Ja, vor allem bei einseitigen Aufgaben mit eigenen oder vorgegebenen Bildern.** Lernende könnten ein Foto oder eine Zeichnung als Datei hinzufügen und sie mit einem normalen relativen Pfad in HTML oder CSS einbinden. Der größte Gewinn wäre, unveränderte Vorlagen zu verwenden und das Ergebnis mitsamt den Bildern weiterzugeben. Bildanhänge allein machen aus einem Dot noch kein Projekt mit mehreren Webseiten.

### Mittelschule und Förderschule: direkter Gewinn

[IdiG 3.1](#s2) verlangt, mediale Inhalte einzubinden; die entsprechenden [Förderschulpläne](#s3) ebenso. Im [Mini-Reiseführer](#mini-reiseführer-sprungmarken-und-quellen) könnten Lernende statt der eingebetteten Zeichnung ein eigenes JPEG-Foto oder eine SVG-Datei einfügen. Sie üben dabei Dateipfade, Alternativtexte und Quellenangaben. Das deckt Bilder ab; für Audio und Video wären weitere Dateitypen nötig.

### Realschule: Vorlagen leichter übernehmen

Für [Gestaltung einer Webseite mit CSS](#s11) ließen sich lokale Bildverweise beibehalten, wenn die Pfade aus der Vorlage erhalten bleiben. So können Lernende am eigentlichen CSS-Auftrag arbeiten, etwa Bildgröße und Textumfluss gestalten. Die separate `entwurf.css` bleibt eine eigene Anforderung, wenn die Aufgabe sie als Datei verlangt.

### Gymnasium und FOS: nützlich, aber begrenzt

Das [Klassenbuch](#s12) bekäme Bilder, bräuchte für die Originalaufgabe aber weiterhin getrennte Profilseiten und einen WYSIWYG-Editor. In [FOS Medien und KIWI](#s7) wären eigene Bilder für Prototypen und den Vergleich von Dateiformaten nützlich. Für Client-Server-Versuche, CMS-Arbeit und reine JavaScript-Algorithmen ergibt sich kaum zusätzlicher Nutzen.

### Beispiel: Bilder als Dateien referenzieren

Ein möglicher Aufgabenordner enthielte `bilder/isar.jpg` und `bilder/wegweiser.svg`. In der Vorschau und im Export müssten dieselben Pfade funktionieren.

### Heute und mit Anhängen

**Heute:** Ein SVG lässt sich direkt ins HTML schreiben. Bilder können auch per URL eingebunden werden, wenn sie von dort geladen werden können, oder als lange `data:`-URLs im Quelltext. Der HTML-Import lädt referenzierte lokale Dateien nicht mit. [13](#s13)

**Mit Anhängen:** Das HTML bleibt lesbar und eine Bilddatei lässt sich unabhängig davon austauschen. Ein nur lokal gespeicherter Anhang fehlt allerdings beim Öffnen auf einem anderen Gerät. Ein Projekt-ZIP mit HTML und Bilddateien wäre deshalb für bildreiche Abgaben sinnvoller als ein Link, der alle Bilddaten enthält.

### Was ein Unterrichtsversuch zeigen sollte

Eine gute Probe wäre der Mini-Reiseführer mit zwei Bildern: Dateien hinzufügen, in HTML oder CSS über relative Pfade einbinden, exportieren und die Abgabe auf einem zweiten Gerät ohne Internet öffnen. JPEGs können den Link schnell vergrößern; SVGs sollten in der Vorschau als Bilder geladen werden, ohne ihren Quelltext in die Oberfläche des Editors einzufügen. Für die Probe reichen fiktive Motive oder freigegebene Bilder. Wenn die Klasse dagegen mehrere Seiten, eine separate CSS-Datei oder einen CMS-Workflow abgeben soll, ist Unterstützung für Projektdateien die passendere Erweiterung.

*Vertiefung · mögliche Erweiterung*

## Würde eine deutsche Oberfläche helfen?

**Ja, besonders beim Einstieg und bei der Abgabe.** Eine deutsche Oberfläche würde den Wechsel zwischen Aufgabenstellung und Editor erleichtern. Gerade der erste Schritt ist heute leicht zu übersehen: Ein geteilter Dot kann zunächst nur das Ergebnis zeigen, und die deutschsprachige Aufgabenstellung in `README.md` wird erst nach View source sichtbar. Andere Anforderungen wie getrennte Dateien, ein CMS oder einen WYSIWYG-Editor würde die Übersetzung nicht abdecken.

### Wo der Nutzen am größten wäre

Bei ersten HTML-/CSS-Aufgaben in Realschule, Mittelschule und den untersuchten Förderschulangeboten könnten Lernende den Anweisungen der Lehrkraft direkt folgen: Quelltext öffnen, den Dot benennen und die Abgabe erstellen. Das kann besonders dann helfen, wenn englische Bedienbegriffe eine zusätzliche Hürde sind. Bei fortgeschrittenen Kursen, die bereits englischsprachige Dokumentation einsetzen, dürfte der Nutzen kleiner sein. Das ist eine Einschätzung aus dem beobachteten Ablauf, kein gemessener Unterrichtseffekt.

### Deutsch als wählbare Sprache

Eine Sprachwahl **Deutsch / English** wäre sinnvoller als eine ausschließlich deutsche Oberfläche. Die Browsersprache könnte die Vorauswahl liefern; eine ausdrückliche Wahl sollte auch für geteilte Dots und die eingebettete Ansicht gelten, soweit der Browser sie dort bereitstellen kann. Die Spracheinstellung betrifft die App: HTML-Tags, CSS-Eigenschaften, JavaScript-APIs und der Code der Lernenden bleiben unverändert.

| Schritt in der Aufgabe | Heute | Vorschlag auf Deutsch |
| --- | --- | --- |
| Aufgabe und Code öffnen | View source | Quelltext anzeigen |
| Vor der Abgabe umbenennen | Dot title | Dot-Titel |
| Abgabe als Datei oder Link | Save as HTML / Copy link | Als HTML speichern / Link kopieren |

### Was ein Vergleich im Unterricht zeigen könnte

Dieselbe deutschsprachige Aufgabe, etwa den [Mini-Reiseführer](#mini-reiseführer-sprungmarken-und-quellen), mit englischer und deutscher Oberfläche ausprobieren. Beobachten, ob Lernende ohne Nachfrage die README finden, den Dot korrekt benennen und das HTML exportieren. Dabei auch Tastaturbedienung und Screenreader prüfen: Sichtbare Beschriftungen, zugängliche Namen, Hinweise und Suchbegriffe sollten zusammenpassen. Eigene Fehlermeldungen der App lassen sich übersetzen; Originalmeldungen des Browsers können je nach Browser und Sprache weiterhin anders lauten.

## Unterricht, Rückmeldung und Abgabe

### 01 · Aufgabe vorbereiten

HTML, CSS und JavaScript nach Bedarf vorbereiten. Aufgabenstellung und Reflexionsfragen stehen im Lernmanagementsystem (LMS) oder als Markdown-Quelltext in der README des Dots. Den Vorlagenlink ohne Anmeldung teilen. Über **View source** bearbeiten die Lernenden ihre eigene Kopie.

### 02 · Im Unterricht überarbeiten

Live-Vorschau, Codevervollständigung, Formatierung, Anzeige des ersten Fehlers und Rückgängig-Funktion nutzen. .16 kann eine einzelne HTML-Datei öffnen und exportieren. Die drei Codefelder importieren keinen Ordner mit relativ verknüpften Stylesheets, Skripten, Bildern oder Seiten. In der isolierten Vorschau ist Browserspeicher wie `localStorage` nicht verfügbar.

### 03 · Ergebnisse bewerten

Exportiertes HTML oder einen kurzen Link zum Abgabestand im schulischen LMS einsammeln; je nach Aufgabe auch Diagramme, Quellenangaben oder Testfälle. Quelltext und Verhalten prüfen. Die Einbettungsfunktion `check()` läuft innerhalb des Codes der Lernenden und eignet sich für Übungshinweise. Für Noten ein separates Bewertungsraster einsetzen.

### Voraussetzungen für einen Unterrichtsversuch

Geprüfte Vorlagen und fiktive Daten verwenden. Ein ohne Anmeldung geteilter Link enthält den Quellcode und kann weitergeleitet werden. AT-Protocol-Konten veröffentlichen gespeicherte Dots, und geteilte Bearbeitungsverläufe können gelöschten Text offenlegen. Dots laufen beim Öffnen und können externe Anfragen senden. Für Abgaben die Verlaufsfreigabe ausschalten und den schulischen Abgabeweg nutzen. Vorab die verwalteten Browser, die Einbettung im LMS und die verwendeten Hilfsmittel prüfen. Wer .16 offline nutzen will, muss die App vorher erfolgreich laden; die Übungen dürfen keine externen Ressourcen benötigen. [13](#s13)

## Quellen und Grenzen der Recherche

**Status: abgeschlossen.** Mit Browse MCP wurden Lehrplaninhalte und Servicematerialien nach HTML, CSS, JavaScript, Hypertext, Webdesign und verwandten Begriffen durchsucht. Anschließend wurden die verlinkten Lehrpläne und ISB-Materialien geprüft. Das Realschul-Arbeitsblatt wurde vollständig gelesen; die Einordnung der Gymnasialaufgabe beruht auf ihrer veröffentlichten Beschreibung. Ein Kurztest auf dotsixteen.de bestätigte die drei Codefelder, die Live-Vorschau und das Einblenden von Inhalt per Klick. Weitere Funktionen wurden anhand der Projektdokumentation und des Quellcodes eingeordnet. Nicht geprüft wurden einzelne Stundenpläne, Unterrichtspraxis, Bildungsgänge außerhalb der Stichprobe sowie LMS-Integration, Betrieb und Freigabe an konkreten Schulen. Fehlende Suchtreffer belegen nicht, dass es keine weiteren einschlägigen Inhalte gibt.

1. <a id="s1"></a>[Realschule IT 2.8.4 Webdesign](https://www.lehrplanplus.bayern.de/fachlehrplan/realschule/5/it/IT#69094); [Aufbauunterricht und Wahlmodule](https://www.lehrplanplus.bayern.de/fachprofil/realschule/it#60916).
2. <a id="s2"></a>Mittelschule IdiG [3.1 Auszeichnungssprache/CSS](https://www.lehrplanplus.bayern.de/fachlehrplan/mittelschule/7/informatik_digitales_gestalten#210044) und [3.2 Webdesign/CMS](https://www.lehrplanplus.bayern.de/fachlehrplan/mittelschule/7/informatik_digitales_gestalten#210049).
3. <a id="s3"></a>Förderschule IdiG 3.1: [Sehen](https://www.lehrplanplus.bayern.de/fachlehrplan/foerderschule/7/informatik_digitales_gestalten/foerderschwerpunkt/sehen#241714), [Hören](https://www.lehrplanplus.bayern.de/fachlehrplan/foerderschule/7/informatik_digitales_gestalten/foerderschwerpunkt/hoeren#241688), [Sprache](https://www.lehrplanplus.bayern.de/fachlehrplan/foerderschule/7/informatik_digitales_gestalten/foerderschwerpunkt/sprache#241753), [körperliche und motorische Entwicklung](https://www.lehrplanplus.bayern.de/fachlehrplan/foerderschule/7/informatik_digitales_gestalten/foerderschwerpunkt/kme#241696), [emotionale und soziale Entwicklung](https://www.lehrplanplus.bayern.de/fachlehrplan/foerderschule/7/informatik_digitales_gestalten/foerderschwerpunkt/ese#241649). Jede dieser Seiten enthält auch 3.2.
4. <a id="s4"></a>Gymnasium, [Natur und Technik 7, 2.1 Vernetzte Informationsstrukturen](https://www.lehrplanplus.bayern.de/fachlehrplan/gymnasium/7/nt_gym#214537).
5. <a id="s5"></a>Gymnasium, Informatik 11 LB 3: [NTG](https://www.lehrplanplus.bayern.de/fachlehrplan/gymnasium/11/informatik/ntg#291293) und [spät beginnende Informatik](https://www.lehrplanplus.bayern.de/fachlehrplan/gymnasium/11/informatik/mug_swg_sg#291251).
6. <a id="s6"></a>Informatik 12, vertiefendes Wahlpflichtfach T: [FOS Softwareentwicklung](https://www.lehrplanplus.bayern.de/fachlehrplan/fos/12/informatik/wahl-t-iw#131528), [BOS Softwareentwicklung](https://www.lehrplanplus.bayern.de/fachlehrplan/bos/12/informatik/wahl-t-iw#117090), [FOS optionale OOP](https://www.lehrplanplus.bayern.de/fachlehrplan/fos/12/informatik/wahl-t-iw#131534), [BOS optionale OOP](https://www.lehrplanplus.bayern.de/fachlehrplan/bos/12/informatik/wahl-t-iw#117092); [Lehrplansuche nach JavaScript](https://www.lehrplanplus.bayern.de/suche?query=JavaScript).
7. <a id="s7"></a>KIWI 12 LB 2: [FOS](https://www.lehrplanplus.bayern.de/fachlehrplan/fos/12/kuenstliche_intelligenz_u_wirtschaftsinformatik/w_iw#366713) und [BOS](https://www.lehrplanplus.bayern.de/fachlehrplan/bos/12/kuenstliche_intelligenz_u_wirtschaftsinformatik/w_iw#368611); FOS [Medien 12, Digitale interaktive Medien](https://www.lehrplanplus.bayern.de/fachlehrplan/fos/12/medien#124548).
8. <a id="s8"></a>Wirtschaftsschule: [Digitale Bildung 6](https://www.lehrplanplus.bayern.de/fachlehrplan/wirtschaftsschule/6/digitales-leben-und-arbeiten/vierstufig) und [Fachprofil E-Commerce](https://www.lehrplanplus.bayern.de/fachprofil/wirtschaftsschule/e-commerce).
9. <a id="s9"></a>Grundschule, [Medienbildung/Digitale Bildung](https://www.lehrplanplus.bayern.de/uebergreifende-ziele#24767) (übergreifendes Bildungsziel).
10. <a id="s10"></a>ISB: [Übersicht der Berufsschulrichtlinien](https://www.isb.bayern.de/schularten/berufliche-schulen/berufsschule/lehrplanrichtlinien/) und [Lehrplanrichtlinien Fachinformatiker/-in, S. 20–22](https://www.isb.bayern.de/fileadmin/user_upload/Berufliche_Schulen/Berufsschule/Lehrplan/bs_lpr_fachinformatiker.pdf).
11. <a id="s11"></a>Realschule, [Gestaltung einer Webseite mit CSS](https://www.lehrplanplus.bayern.de/serviceinformation/l240554) und [Arbeitsblatt, insbesondere S. 1 und 3](https://www.lehrplanplus.bayern.de/fm/71/RS-IT-2.8.4-Aufgabe-GestaltungEinerWebseiteMitCss-20170510.pdf). Ergänzend: [Kriterien zur Beurteilung von Webseiten](https://www.lehrplanplus.bayern.de/serviceinformation/l101657) (IT 1.7).
12. <a id="s12"></a>Gymnasium, [Erstellen einer Hypertextstruktur – Klassenbuch](https://www.lehrplanplus.bayern.de/serviceinformation/l450380).
13. <a id="s13"></a>.16: [öffentlicher Editor](https://dotsixteen.de/); [Projekt-README (Stand 240d12c)](https://github.com/fgeierst/dotsixteen/blob/240d12c/README.md) zu Editor, Grenzen und Einbettung; [HTML-Import und -Export](https://github.com/fgeierst/dotsixteen/blob/240d12c/packages/dot/src/file.ts); [Sandbox](../SECURITY.md), [AT Protocol](../ATPROTO.md), [Freigabe des Bearbeitungsverlaufs](../STEPS.md) und [Umfang der Barrierefreiheitsprüfung](r0030-audit.md).

[aufgabe-1]: https://dotsixteen.de/#dot=1hVNBbtxGEPxKg7okwooLJYcAAr3GxrKSQNocRCUGHObQ3Gly2iSbi54ZraNTDvlBHpCL3pDT3viTvMSY4a7lWwASnAG7eqq6an7L1qFpsaYrWLckPiiGxiu2V_CmLOEpDPBW_D5oky2ywhIa0lVhL1f3aPaknfPofbG0l6tiefxbSSH4uCoQrFLzqsrOUFqqR19lq1_EkcJ63hdLXBXLWFtJMSALsHlVZS_VlQAUu1WJg_PYOlDaoTIpCexZoaWBWBwOcINWdXo2pHmx3MV2y9gvLppx9KSrtyzQcOf5kRyUWxv6nY4fqPPF8liRLbL5Ofu_SVRSyWUeu2AAwwqGCUpiT2BI4cvJAEoO74m3VgiIhQRu0XkSaKbDDGxRnk7wr-rR_PE1BDFgUIN4UvhwAibE7bhrFrAhmQ4L-Eks9j6V34Tpn7ySbxItJa5BggKLi-Qvbqg3OUx_iSEluEGtSRJsXTs_PYuhBdTsvhDiRsDgHJP1sGcCDE0SV3b89BR1spDCHVntFBufwx06BwYd_PiwuQM3LhKMHLDzeSXf5skkGNinPhsMDqZDTQqGZBbUs3Q5XOt02HZgUHBr4QHrI7WQCu9Yus9NHjAOOWik2tJ-era9B4vO51AyWecjqiaOr6EhzRF-JU2KNUj7Olp52_O2g8dRU891HW_DUa_AA3vqZ7kOrkfvXgZsZlt-xoFkMe_gtkfnCEaTdM1-B3Wzo6fi-Zz52oFlIZYcvid2O6b-CtY9fYRNcNH8__78G76r02fDwhf3xI6a6WCVNIcfXlhcjz45bkb1EGe2H4-UPnsEbAXmCzNQH02p5OwM3k3_ajzqFEhHJ26x4ALOz2Mor87P4ZoUHG-tr1HpFL6oJVp-ccyNj4mxTJrP4DdlGbH31FJ_zPCcv8VL-NJ4MIXTwTo4R5Ykz37_BA
[loesung-1]: https://dotsixteen.de/#dot=1hVRBbuNGEPxKg7okBkVBcRbBylwFynqdLGzlYDkJkDCHpqbJ6RXVFHpmpMSLBXLID_KAXPyGPfnGn-QlwZCSvcglB0EipqqnqqvEX5JviN2OqWm6jy5IPYNFTeKDYqi8Yj2D16sV3IctvBF_CFolaZJbQkM6z-10fovmQLpxHr3PJ3Y6zyfH00Jywf08R7BK1asiGaHUVLa-SOY_iCOFxfCcT3CeTyK2kHyLLMDmVZE8owsByHfzFW6dx9qB0g6VSUngwAo1bYnF4Rau0Kp2D4Y0yye7OG4S58UfVdt60vkbFqh443lPDlZrG5qdtu9o4_PJEZGkyWAgBcF9CnFACsMhvIcdGsNxTVOl7QV8KOSEfoKUuN7U2gYxMxhNzYvpOV3Aum1ancHBsqeeJrj_L9YQVfTl0ynObLs_6gCcVe06uPGeHZcNwfvTxNHL6fnL6YsL-JCkSZImo_8LsJBCplk0jwEMKxgmWBF7AkMKnwYKKBn8TLy2QkAsJHCNzpNA1T0OxBrl_kT_rGzN759DEAMGNUhcx7sTsWdct7sqhSVJ95jCW7HY-B5-Fbq_s0K-6GUpcQkSFFhcFD--osZk0P0phpTgCrUk6WmL0vnuQQylULL7xIhrAYNzTNbDgQkwVL251Ybv76NPFlK4IasbxcpncIPOgUEH390tb8C1aU8jB-x8Vsh51ncLtuz7OUsMDrrHkhQMyWCoYdlkcKnd43oDBgXXFu6wPEoLPfCGZfM05A7jkoNGqTUdugfbeLDofAYrJut8ZJXE8WNo2-8RfiTtHWuQ-usY5XXD6w3sW-1nLsoay5NfgTv21Ax2HVy23j0v2AyxfI9bknR4gusGnSNoTe9ryDuoGxI9gYd7QtVfZFmIJYPTW2QGi4Z-g2VwMfx__vgLvir7ryULj2-JHVXdo1XSDL59VnHZ-j5x06qHuLNDe5T0lBGwFRj-51tqYiiFjEbwU_dR41WnQjo6aYuAMZydxVLOzs7gkhQcr60vUelUvuglRj4-9sbHxlgmzQby69Uqcm-ppubY4aF_6XP5-vVgX04Hi-AcWZIs-fVf

[aufgabe-2]: https://dotsixteen.de/#dot=1lVTNbttGGHyVAX0zaAp2CxQwZBVy5RaCnTatUwRImMOS_MT9qt2Pwv5YgU5-h16LnvoMPfmmN_GTFLuUEiM5FRAgaXc5M9_MLN8X87jqVUOXeMXCZ78Re1rtn7Qjd4n7jYvSW-XWJIjS4ddIxpAUZTG1imVWCzDV57N59CsTeyhBx4SlV2460efjvqgHKMfqzKiGzFVdLEUrE-oibwNTBe1odVUXJ3FFri5m76LF7yty04kaISaiHsZfntrAg4C7q7oYjyOohqWjj1d1cXb-GVZfzOZHHH1xXN0cF2GY-gBiIdwy-UbJuppONgfGA9Gslukkz1qUxfg5-T9W1VLLeYWlxcvz6LkJIA_f6kHQKZ8lVbhx_f4f2VGWJdhtiQMJfnGhxC5aXBP7DZMZZV-7_VO7pgo_cYOOLIQiCeaNb7VwOAxH3JMQlosSyvjhAL2ObkeCn5UlAVv8MHRU1XJR4b7VjrjB0JB8oeOOZV2iI4ddRJf2vub0G8fSh4yjIhpii4fBaSUdyQEDz49_H0N-fvwLolpdYsuUrehJh6qWbyr8uH_qsxe4ZtNBs-ziZ4GdclECuRJb5WGVwDPpkO1_GARbshkvP8s-VHhLIuhidp5M4wN6sqrVAVr5UKY4DsgendrFqpZvK7x2Q8Pk0igdZf0elgPeqCZz3SQRUNFXuEtT-pA4_qAtsfFQFo5bHVIKKcjvUyVuDbfrZEs2c96kKwgVV-hI8IYDmdFej8UQ_IuRxzxyauX4D7dGeU8YEtJh_zY6n6V1nyLOPONdTz4SS_WpTZeYG_qIV9GnQZ4f_8R3Tf76qujHqmWWxRAg0aEbXIBqSmyHg6Q70m7t1CqAde6QV9aSSanWcnKCt_t_XaJa7Z9cemN4OmpLB85werpcXJ6e4oZH-WPnRn8c7lMZMzOxWGWSj-vB2gSfnn1xF48guXQps_yKOXYUu-iwXCCtVcWH_wA
[loesung-2]: https://dotsixteen.de/#dot=1lVVLbuNGFLxKgd4ZMmVpBklgSA7s2BMItpNM7GCACbNoko_sF5GPRn-kgVa-Q7ZBVjnDrLzTTXySoJuUrcRBgAACms3urqpXr5r6OTkntvdMTbP9bL3UJ7hh4aMfiS1V20dtyJzg9t54qVtlliTwUuK9p6YhSUbJrFUsp5kAMz05PfO2anwNJSiZsLDKzMZ60q-LWkEZVkeNyqmZZ8lCtGpclsRlYKagDVXzLDnwFZksOf3oW_xUkZmN1es9ufFULCluMzg328diSbuds7GoVf9kqXDcCbicZ0kPDKdylpI-zbPkaPIiQE9Pz3aMerp7e797iYapdiAWwhWTzZUs09n4fmAciP6F9VnqfxH7CiXtFfIioOLaGxpmAXtVY82l0_MsmUyPswSauNZuniVvw8x0Dc2zhNs6S_7u-O2SNxuKFRi8a7y1OVPtpX6W0lesnEYQfnOM6THevznGMb6Iz3eTaRizBBU3AVI6CYVZZ7plYHWkmuf50U7mV1kyfilgbFf1y6ziulD30bpLrkkIttDUKsdhxEfiQouXOtoTIpXOxntnBpPGey7t92I2jglNRkn_O_g_Ac8kk0mKRYv9_ag5dyAbdHaCUtkYjxSXpt7-KYPBgs2a2JHge-NG2PgWu7vWR2jodIpvOUdJLYQ8Cc5yW2hhNwSNeksWFyOoxnYD9NKbDQm-Uy0JuMU3XUlpJtMUt4U2xDm6nOQfOq5ZlqPo4sajDGuvOe29YaldxFEeOXGLVWe0kpJkwMDTwx-7q_n08DtEFXqENVO0oibt0kzepHi3fayjFzjnpoRm2fgXgaUyXhyZEdbKolUCy6RdtH_VCdbURrx4lq1L8YFEUProPDW5daipVYV20Mq6UWjHgGxRqo1PM3mb4gfT5UwmlFJS1G_RssOdyiPXZRAB5W2K61CldYHjV1oTNxaqheFCu9CF0MivQySuGi6WwZZo5lleq5yg4gUW3LGjprfX4qJzdq_kvh-xa6N-hqtGWUvoAtKwfuWNjdLK5xZHHl9FIs1CLOlzmk5w1tAn3HgbCnl6-A1f5nF4FfRd1CLLRecg3qDsjIPKR1h3g6Rr0mZpVOXAOmbIqralJnQ1k4MDfNh-NoGq2j6a8J23tNMWNhzh8HBxcXJ4iEvu5feZU8MH7jaEMTITS6ua4OOya9sAH87u3cUdSAxd6Fn8Y9hlFBtvsLhAeJcmv_wF

[aufgabe-3]: https://dotsixteen.de/#dot=1jVNLbtswEL3KwNkZioykiwKGkcL5oAkSF0Ed1Iu6C8p6FgmTI4OfOvCqd-gVeoassvNNepKCpOwmaBYFZEgmh2_eZ_i1Nw7LRlQY0nQhg2Zs3JCgGPSltVo0KGi7gaIJdB24AfeK3sgIxWdzJhrJk7PDudFAnuRVYb1aaKQ_sej07A4OaxEcRgN5ul9fn53vnhcSlpShG2awbJflaLDOKIOXMG9g3i-14K0XwS3ka9gp_FYrbkBG-crGL34TdzRIUnpFLz9H_-vCnOd8UtI4LKmGpSmUBzkPCc6VCcfsy0v6qCqqoGpwFHv9MLmjWsFBV6BbLZyLLYKhcyi3VtDUnS3pKtLIJaScj7TokzAoKIIZSAsLutIwYA_yUBpMq91TNLSc82kZyVioKiu6mE6PP6OBpuXu2WYWHf4rmgetVAujfOyW6DJdK_awjQ1cU_zBb4Sjey38loJJtB7w6Ms5vytpBmaqU-c7SLuyYukJYSGTkIvJlLZQjS9o94vrqKRurT9gJMp2z6WgVjJISUvj4Fx2O3QnuaSZcGSCcx7OUx0ylIibjoxYxHKhXQzgsvUfkthagS6Fh4p7wVENk0jh0VtBoipj0rdaLVb0vbUp7HEVLwyJlD3Tg_LQWaGLuO6v32kxp8VFZ0KXZBuRuv3bYF0yst4X5z75ZpJUDMXlYTSGNNZ4pElwHpZ-__hJ76v0mihWx5-hHJa75zgWOc-uy2XriYPtTKkK2rT_5KIkR8edMAbaJ-1HRzTbPdnY6sW8dNxiwTH1-3GmsrBhvx8nNsnIB_aTWSSvGw21kNHqHJ9rtU5jmmAm0_35Gexqi9AUlGfPxDxvWArt0Q3FDJVL967Ln1aC2fmy9-0P
[loesung-3]: https://dotsixteen.de/#dot=1jVNLbhs5FLzKQ3tntFuwg8wAiuLAiYNJYGsQREa0iLJgN0tNQuRrgZ-xoUGA3GGuMGfwyjvdZE4yINlyEiSLLBpqke-9qldV_bF6Ce23Gsbs733kfkqLTkXDuPVTgmbQh8EZ0aOm3S00zWFk5B5c1dXMCs3nKyaaqdPzx77ZRJ2WU-GC7gyoM8L756vKluZVla9T29n5NTy2InrMJurscL49f7l_6BQcaUtvmcFqWDezybbMnYyDfx3l3doI3gURfae-B1og7IzmHmR1aF16458izSZ53aqumhGB_iYrXK_5pDVDt5lS89TBPqOtkFInKcf_reg2vRsiyykdQa6f4Ldn9Lmqq6qujn5V7xWv-LShi7gmCUcL6ADyAQpcKvMceyhv6A_dUgstwUnENzfza5IaHqYFXSWpEkS0dAgAjb0NvU40SglpHxIt-lNY1JSGWSgHB3ptYMEBFKANmDb7-2RUs-KzJpFx0G3Z6NVicfIePQyt9w-usBjnf0fzcVeSwuqQ0DJdpjeaA1zvIktKD8Kt8PTOiLCjaDOtG9yFZsVPGlqCmWRGvoZyGyfWgRA7lRd5NV_QDroPNe3_ZZk2kYMLjzMyZXfgUtOgGKSVo4vofVE7jp3c0FJ4stH7AB9IxjJKpEtPVnSpXBifDLgcwou8rNSgSxGg0130JGEzKdwFJ0i0TXL6yuhuQ38NLpt90faiBYnsPdONDjBlQ5_m-q9658PiFtejCKOTQ5o03l9F57OQ8lBccOI6AynN0Nw8RmNKFwZ3NI8-wNF_X_6h39v8M9esT95De6z3DykWxc8R5XIIxNGNorQ13Q4_-KIVJ8W9sBYm5N2Pjmi5v3cJ6pu8jNxSwQkdH6dMlcWmx8cpsXmN0nBIZp217g10p5LUxT4_GJNjmsfMF4f-Jdxmh9jXVLJnk59vWQkTMIZiidbn7270nzaC2Yem-vQ_

[aufgabe-4]: https://dotsixteen.de/#dot=1fZPBattAEIZf5Ue-GUfG7qFgFIND2hKclNCWBlr1sNKOvFPLo7CrdYpPfYdee8wz9JSb36RPUrRr1w5JC4KRVjPz_fPv7udk5quFKmiCea2cIyl8aSb42AhmEFUanCWDJFsplmkuQGZGYH2aJyyavuUJWlWE19M8ORnlyfSoTTY0o1jk6xCBrOZppmAsVad50mOt8mR6bZuKa1xolQ3VNBvW_Hx2TWs-pF_Smh_lZ8MdJnNUttzITmjHeCJzBzDjacCa8TOgG-KWLDb-Lytidu2fYcXC_8BiIzN-0ikbBouTQRKf3r_3I5dcRinmNZdL8Oo4EcpX0Ey4ZFm6FK87GTBklXcD3DFBe6wbgSaL7c-CrOPStN2IF1rBiw6jYtmsVq5Ncxmn-ERcGiFoS4z59t61pSGZHJUPHhUfKqrtg8VX0iRBD4iFBNcVcQ3d2NawDHDXgCw0lwaGpdo-GNuBX6Q4I45qKjJ1GyTf0AIbb7cP5bKLRxpSvLKL7b1sCHveALe2KZgs2AiUd0HiZj8OCYT8QZDa-LSzNvq6bmwgzorudkRfSfCBW6qhu0kczpvWpXhfGktcxEXBW7UiGcSv3dag6Trt_s-9jUL0Pjly4jXsPCCWMLy7ZaonmNX0DVfedUfx9_cfeFmEcMXCJ--IHQXPyKZ4c1Bx3rQQb4PNUEWwOUq6JGOXVlVtcIVYnFqtqG7D7L0ebra_bIcKm6eZHO21dQkn6Pfn0rQkYYa5kpYm_f7hXITl4CiBJTLt7kR4WaTJlz8
[loesung-4]: https://dotsixteen.de/#dot=1fZPBattAEIZf5Ue5GUfG7qFgFENC2hKclNCWBlL1sNKOvFNLo7CrdYpPfYdee8wz5JSb3qRPUrSyY4e6BYGk0cx8__yz-hKdEbs7prJsH52XxRTzUjlHkvncTPG5FpxCVG5wFg2jpFIss1SAxIzB-iSNWDR9TyM0KguPJ2l0PE6j2V6bZGTGfZEvwx1ISp4lCsZScZJGR6xVGs2ubV1wiQutkpGaJaOSD2eXtOJd-iWt-EV-MtpgEkd5w7VshHaMv2RuAGYyC1gzOQC6IW7IYu2fWT1m0_4Aqy_8D6xvZCbb0J4VvZ-zW2_bp3yJta9w0cUOcZNRWEg0jPrr6N_bSyWVcYx5yfkSXO0nQvkCmgmXLEsX422nAYas8m6IeyZoj1Ut0GTR_srIOs5N0xlyoRW86GAMlnVVuSZOZRLjljg3QtCWGPP2wTW5IZnulQ9fFO8qivbJ4htpkqAHxEKC64K4hK5tY1iGuK9BFppzA8NStE_GduBXMc6IezUFmbIJkm9ogfWznfsjxHhjF-2DrAlb3hB3ts6YLNgIlHdB4no7DgmE_E6QWvu4s7b3dVXbQDzNFiqj3lcSfOKGSuhuEofzunExPubGEmd9UPBeVSTD_m2zGtRdp833ube9EL1N7jm-CCDDQixh-PAzT3Fa0ndcedcd3N8_fuJ1Fm5XLHz8gdhR8IxsjHc7Fed1A_E22AyVBZt7SZdk7NKqogmuEItTVUVlE2Y_OsJN-2g7VFieZnK01dYlHGMwmEvdkIQZ5koamg4Gu3MRwsFRAkvPtJsT4WURR1__AA

[aufgabe-5]: https://dotsixteen.de/#dot=1jVTBbttGEP2VB_pmyFScHAoIigIldtzWtQNERn0oe1iSQ-2Cq6EwO5Qan_wPuRbNxd-Qk2_8E39JsSTVGPClAAGCmH3z3rw3yz-SZVutTU4zfDRWtt6waUPdcqUzfPCOWNFyiRXJjiSZJPONcbzIGJjb08UBc7Jym9YbdQ3Pp_Z0qOetasPQL1t6myXDV5YslnllrCgxDFdi1sTz6VAcYFshuPJtlhjWfSOaJZDGxxZBjbYhSxbXTWFRk2PCcuiRzqdboUXG82kvMJkkw3P0f-bKOOPTFCsl71E6wa6RCUpHWJFTQqTQGZ7u_7k1zKi6ByuKkgTcPRQ2KOF9G2A2uDJS67un-7-xKqyQy2HaaoI9-cJGsf1EPfIgq3TEQbGmnBh1951ZKc34dYpzWXcPfEf41ezMqhC31Rnek9vg0ruijp2jpJd-RvrQeE-M5x5h4xQX5zeTnn_VmxkbvH71Cp8uI6jqHmWArMm3vKZn4OhWdGSkC3fkFCShsBHA6X8D94fGQQP5PCgcoyTGh6akFD87EuydlGBXWA3oHnOSgF9YSZiiFaGwrqg1zfhNilviCI-qfiMrtZhKQW1hx-FKoRBo0B5Zrknv9iT1jiTEU2uX6wRbafJI3GOosPpjMtOGFL-TrD25mFJwg1U95yY6HraO_Ay3JmDfShnt6VdiAmsUFLCm2pvtdtipMewzEzOpzYYYd610j0X9Li7aEN6ukT6GZR5vX59lFH_jlPzAHHDWaHjma-8zrmPDyWjIpTdx9iZ2GuuXrYQhrMPhgWe45rCOyXH6bKqlp79w1QYlwdP9V_yU968rx-7kM7lAVfdohSTFxQ8VZ42CW0EZUzb5BPvmRUbO9vsXzGZDPoaZ8dERbrvvEqmGvBwFOmiLB05wfPzies6Oj3FGcri3o_X9Evd1jH8KiiSxw8X5DaYY9jqC47e0lY6ZmDwdi7Dkum86w3noozzkmCZ__gs
[loesung-5]: https://dotsixteen.de/#dot=1jVTLbuNGEPyVBn2QbdDUehdBAFmS4YfiJF47QGTEhzDADsmWZsBhU-npkXa9WMD_kGuQXPwNPvnGP_GXBENSWQNGgJyIwXR1VVc159foFI1bGbS2eXSeliP4TmleWUXKu9LTQkZwZg2SgKcC5shr5CiOxpUyNE0JYKwPp1vMwdxU3ioxNY2H-rC7z7xITSCfVjhJo-6URtOTbKE0CxIoWrBaIo2H3WUHWzGCKSZppEg2NUsaAdc2tHCixLs0ml7XuYYSDSGcdD2S8XDFOE1pPGwFRnEUxVFekxPo-8AEijr3FZIkv3vkT3O0mEvNu4OdvmSwd5TSfxV1Ggd7iSqK2RpJ3hsnSMi7g9yavBzEsLsHkyl8DmP0HRPBj3JWkwQjJ_DhYnYDQ7V14FgrK5MrxaWk9PbNG_jpMqXPaWQNGUyjEbyLIY0qQ16QwvmbLx-OUvqydxTF0c7_SSyllA4TmAtaC4VhWNccQ2EQ5mgEIZgnI3i-_-tWEcGiedAsUCADNQ-5doJw6h2oClqVx8_3f8I814wmA-UXMWzQ5jrE0HkckFtZhcFg_xIzJCibRyLBJKW3Ccx42TzQHcKPaq3mOZuVjOAUTQWXwcnQOUh6vSmB3tXWIsHL9KEyAhezm7jln7drEhp0lgbQonniDrJE62mJL8DBreBIT-fu0Aggu1wHACX_DtwW9YM6tJkTMAQFEpzVBSbwvUGGjeECyORaHDRPGbKDH0iQCYMVLtcmLyVJ6V0Ct0gBHlS9R80lq4UA-lz3wxWMzmGnPbBco9xtkMs1sgtVS5NJDCuus0DcYjDX8nUy5V0CvyAvLZqQkjOdVS1nBdsnYAS3ysHGcxHsaVciBq0E0MESS6tWq26n-rDPVcikVBUS3HlunvLyOCxaF9665jaGk2ypMmyzDOJvjKDtmB2c1-Je-Nr6DNehYdwbcmlVmL0Onfr7S8-uC2tb3PH4RUukDaGh5MVUJxY_wpV3ggzP93_At1n7uTJkDn5G43DRPGlGTuDiq4rzWoA8QxFSVlkMm_pVRka3--dUVaENYaa0swO3zSMHqi4vgw632kLBAezvv_o9R_v7cI68_W9769slbu-3zwgGktChfT-g2-sADmf2C-kzUVnSX4JG0_wtI5i5Nsptjkn02z8

[aufgabe-6]: https://dotsixteen.de/#dot=1nVRNb9tGEP0rDwwMywZDSW6NAjKtwEbcjzgOgtiAgZQ9LMmRuPFyltkPOVYQwMhfaI9FTz7m3FNu-if6JcWSku24X2hPXM7OzHsz82Z_jA78ZCpyGuG1ZEt2LtmOcKJLUirGaVEpkhOC5xJnZN1kcaMURXGUVsPxXUTar4bjjNOJNvU4YyBVIic1PnXCuJycEVP0lh8_bSGV3HgHFjXtZ5G9u88iuKsmGNnXOZksQi15P4sGWQTrqAnHZDDMIsyE8sFxOAh3ht56aagcp_0O9B5-YGiFm6O38RB6vrr6H7i7_4L6TFSGHsC9CbZ_xKrFu9ua1kg7f4uUe-c0jw_JUFExcdpfWTJO-6sxpM34iMuuvSOk2rvGu_Hy-pe0vzqn_WYcxVGbF-9RStsocTVCrnRxsYcPURyVuvA1sUveejJXp6SocNr0NgPG5lYiyvJoRuyeS-uIyfQ2rc9r6TZj9MiQnLK0W9gf432gvbYkjaEQ9ZQmwivX29rL-MPWXhRHj_6LDjPOeJigVRmhlg7DwQDLj59av64zmGnG94JLCG9jXAoLFkUFkkw1wqiQk8QuNjpkhvATlFTjWLPTUJKmLsEPNXhxU1Shyi5qKnMHshC-qL4IlbT-nekaZG5DErwm2XIKPq-oqIhtURnpVuyPFzfWBWvL_-WEpCJOMt5JcGSmixueE56JmTgtjGxcgnNixhuqu-omWF7_diuI5fWvuFCyuHAxrFYKpbB4afTUiLq-JcCep6EVtVBojO4qu5RUkqm0WhEpiXHYLbGoccQlQfCc5LQl91XSTuTP_d_FxggvQq_nlyTb1MQtF2IMh4N4Z7f1JWOLKoyD42407JVauw8Hg7jLmWAY73bmu4K-1ab2ShiwLCoHwUxV3dL6OsF3MkfZJsZT7eLuvJpBqDuQbE0X3swJZ2ELFEHkI5wLi0pYh9KDzGXQl3vSWqV1aIS1kox7EgR4HJqMmTYoyeAgD6_pSkOMM-lIdcA2kLBJ0LKhO2YvRB0K77gdK2EtQYdMq_tjb-ztFFrnDqd7tlFJJskJDknaRpIa4UDRO5x468hgef0zvsnbz4lk-fgVSUuTxefKkHnYH7A3KLVxEHmMS72i9Jwqc2HExEFWHNplRV2Tckmo_dEjnC9-NwFqsvhsgqwsrbkFh8fY3r630Nvb9zelO8atGG1R6b9avXaWIcv6CQg5ztcCdejof7FLMSpJ5qGqk-inPwA
[loesung-6]: https://dotsixteen.de/#dot=1nVXNbttGEH6VDwwCSQ5DSWmNAjKlIEHcn9gOgtiFgVQ9LMmhuPFyqOyPHSsIYOQV2mPRk48555Sb3sRPUuxSshynadGeNJydme-bX_0SPSZp5pKUWn40jmcjvJRsyCwkmxEOmoKUinGYV4pkSXBc4IiMLZeXSlEUR2k1nGw80n41nEw5LRtdT6YMpEpkpCaHVmibkdVihu7V-w89pJLnzoJFTeNpZDbv0wj2fO6V7OqM9DRCLXk8jQbTCMbS3IvJYDiNcCqU84bDgX_T9NpJTcUk7begN_A9QyPsAt27t6EXq6f_gbv9L6hPRaXpFtwrr_tHrFq8uc5pjfTgq0iZs7bhyWPSlFdMnPZXmimn_VUb0vlkl4u2vCOkjbNzZydXF7-n_ZWc9ueTKI5CXLxFIc1cifMRMtXkJzt4F8VR0eSuJrbJa0f6_JAU5bbR3Y7H6PQSURS7p8R2XxpLTLrbMS6rpe3E6JImOWNpehhP8NbTXmuSuSbv9YRK4ZTt9nb8a96wsShJFaQx3hjnTmtieyT0jGxCijwfE1wUWcycrURGjPHKN7kxVkko5SPzLBT8Bsy6_xuvtearLqGHG_vw-YWxNy8bja6n5k0wxmCnldI2RPt1716vLQo2GWyNMcS9Dbc-hoNBYPCujfy1brT97PRaOhhfh0xss9_kQtGh1ZJn3U5B95_sduI1tLHnikbotDXOzzsx1uIInd2fX3QCum_Qu95OFEd3_suh8KSHCcIZINTS-nxw9f5DsGtHF6cN40fBBYQzMc6EAYu8AkmmGn6XkJHENu62yAzhShRUY69h20BJmtkEP9Xg5WVe-TFsvWYysyAD4fLqM1dJ68_Tpgbpa5cEL0kGTt7mBeUVsckrLe2K_d7y0livDfyflyQVcTLlBwl29Wx5yQvCU3EqDnMt5zbBMTHjFdVtdiWuLv683tiriz9womR-YmOYRikUwuC5bmZa1PU1AXY886WohcJcN21mZ5IK0lWjVkQKYjxur6yoscsFQfCC5CyQ-yYJHfmy_tu4O8IzX-vFGckQmjhwIcZwOIgfbAdb0iavfDs4blvDTqm1-XAwiNuYCYbxdqveJPR9o2unhAbLvLIQzFTVgda3CX6QGYoQGE8aG7fyqgc-b08yqE6cXhCO_JlSBJGNcCwMKmEsCgfSZ36-7MOglcZiLoyRpO1DP4B7vsg4bTT8XXmUzURGqxliHElLqgU2noRJ_Cxr2jB7JmqfeMttTwljCI2PtHrfc9pcdyEYtziuDECVZJKcYP1_O8IjRW9w4IwljauL3_BdFn4OJMv7L0gaKpefKk36dn3ATqNotIXIYpw1K0r7VOkTLUoLWbEvlxF1TcomPvc7d3C8_Kg9VLn8pP1YGVpz8wb3sbV1Y6G3tm5uSivGYRhNXjV_t3qhlz7K-gT4GMfrAbVo6X-2SzEqSfr2VCfRr38B

[aufgabe-7]: https://dotsixteen.de/#dot=1lVTNattAEH6VD-UWHKVpCwXjuNjUFJKmLXFLIFUPK2tsTSyNxP7EqU-lr9AH6CXHnnvKzW-SJym7q6RuoIWAQOzOfj-z80mfkpGbL1ROfUxbpc2sXBFLH-crYrzLL2hpqQfiBQlpnDtjlRRJLxmUB8MtAA32y4NhJoN2OMidtY3AfmnpMEviKkvAxWGWEMvK6fmeypLhqI8D3H77Cb9Jek4y2I-nhxg0zrbORtDC2VLlJB4FpVntVSqn6jBLXncVjLJk-MSTDfYjcjjYbx_hJ8-S4fjRfvJ_-hn_00-kMK3Sa6YqCPtS0kvis_OIOWSSyUGKc-JZKeR9e2nl2koJ5psb7bf-5psY1KSXFoZnJYyv35t2UmCpRDqiidMNCrV26811WZGkmDYPNIRELGolYMGRulTTmebWhlM4rpQxlGbyNPUAiJqVKJgM1Xjv0Wvf23aI-hgFE-MUR1SQxrE07RymqSosSJTbdsZi0HoFKQjTyICKFiRpJs9SnCpLWDvSxvZxxoRLpgpsrPfa6fSwIhEULnipVdUViMUvxij05ma2NPYl3usmZ9IgA-VMOCWNZdLke0JOXPiLIas31wuKzV5QQTWOK54t00yep5joFbENmIeTGsPV9-Py0QgSa-JFlJzDX8jUw6EkxSvvpaOzdM9VEm9-WHwUS3oZB4DXnKOIN_eqsb3gN2bGySLI-J3Yjd1uQuWpj1hoAJeNDhZGuf9ddI4EH9hSFemNpzepH4amP5pvVU3Si6suFGg8U1c_djreZ3F3OOrE_xJKFmJJMSY2LVPVx6iiK5w4Y0nj9ut3vMjD64SF906JDc03N6Um_bBziNMoGm2h8h5WTWfpDZV6qdXcgsuQfaPqmiobet_Zwdnml_ZSYUwhv3fe_IE97O7Gpvq7u2Eq__sA0wjYGo9HTfhPGGq2ILtSBpMrq1UPZUgdC9X30UiTz78B
[loesung-7]: https://dotsixteen.de/#dot=1lVXbbttGEP2VA7qAJJum415QQJZUWI0QIE7aIGoRwGGALMmRuBE5ZPdiOTIMFP2FfkBf8tjnPPlNf5IvKZZL2axRF_CTwZ05c87MnLHeBlOSupZUFNvP2vJyiHktlE7zNUke4nxNEj8nH2hlKATJJTEpnFttBGdBGIzy40kHQKOj_HgS86iejBJrTMUwH2sax4H_igPIbBwHJHlt1eJQxMHkdIhjfPnjb7hHUgvi0ZHPnmBUWVNb40FLa3KREDsUhJLisBAJFeM4eNZGcBoHkyeu2OjIIyejo_oRepI4mEwfrSd5UM_0QT2-hK6F2kgqGmIXCsIgCIO0EFp3F4GrmIE9LYqswhhPTmJ2DyR5I_KCuD_wGYDJpY7axIMxjk_8syJjFXejTeA65mtXyhOeSyq6pHRpiLP_EOIkY4zvTnbwirWB7vgAY1xBDMG07sL7gxCJf71H1h_g-iTmrEptSWyi3yypj3MqKDWV6vf27ibVG0SGLs2PFRtigzHez9sYpkN8ddWVESWRC1y7FbxvhraoFPpe71uZhWgz36FaND5PTURslCTd7xYatAP2SMEbdwoY40G9t-bo4QAyGzTjfjB75782ORJZNrsgNi-kNu7i-r20kOmqF6I_wHiyW3arI7oQhXVqWrVR1xcH6Lnue37fTsd1EAZ7jzhzN7bjCOck05zJmc45W9i6EIzF9ka5p3_Xm2mUpFYGWqY5tIvf3oTlDCvB3BaaWVUhExu72X5ykiPMq3scTMwGpWBIxnNxIeapkrVpsnDmrEtRzF9HDgAWaY5MkqYSrxx643rr_o8a4rQRMY3wnDJSOOOqXkBXRYElsbBdZZI1asfAGWHeHkFBS-Io5m8ivBaGsLGktBnijSRcOCNKbZzWlifEmpiR2UZLKYo2QJLdxxSZ2t6kK21-wCtVJZIUSENY3WRxZSQpcj0hIZm5wZBR209L8s1-oIxKnDmDRDF_G2Gm1iRNg7m_qSlsebuu5mYchXORp1zADWTu4BAc4anT0pYzdFsrJ7n9y-BXNqRWfgF4JhNkfnJPKxM2er1nLC8bGvfiuzHdJkQSOYs1DeCiUo2E02QpEmoVMX6RhgpfXrvyOnLLUHTH-ZMoiUP_1ZoClavUxs-s8vPMdsmexy4aolyyuxzsfg6HOC3oEi-tNqTw5fc_8X3S_HkpWR6-Jqlpsb3JFan7nYOtQlYpA5GEWFetpBeUq5USCwOZN97XoiypME3ve3t4s_2sHFWzpsa_O20u4RD7-76p4f5-s5X_O8DIAzrrcaiZvDNDKQ3IrIXG7NIoESJvXCeZyltrRMG7fwA

[aufgabe-8]: https://dotsixteen.de/#dot=1fZTPbtNAEMZfZeTeqtRR4YAUmaBUBQ6lqIJKlcAcxvbYu2Q9G-2fBvXUd-CKOPUZesrNb8KToFm7bQ5QKZI39jczv_lm7K_ZKrYdVrSAMwxobJcO1FmniaHVJpDjbJYV6nh5idHXqhrunadiro6XJRcGKzLQWve6zEZ1mS0fMxTz9FyEngzVAXSzLywZoLCboC3DNZpIr8uszJYrY6iYj_f_qalircpseTLsakXuWanfaDJltvws1_2sxXxEkuNm5AqO2pbcDSpTZuCsSQkChujLbPkSVtxRZQMV841ERTNWNBoaDHi0fmj7iXAVDPpibvT_lY-AtcJaPa-dsl60BvmGuB12ykn_KaaYR7PMZtn4O3huoCWXfJzDqSbYHyooDDCZCpEbGE3L4RxrBY0mWEW_RWWgjbwWH3073CndLeCKHPy5_T0G_Ln9BRj9drhTJszAW2OAo5vSgSdFnMMJaQmRYUuAqIgBjaFHo-EmumFXr9e274nzkl_k8IV0B8OuIgcNOfigfSBAnsFWE1ynAo_hHTlsJMtYE7zmJodLSiFSqHGk4a1mH8iYyB3xYo9pJufJD0EUS_abzEt-mcOJDoHgO_XIDfEMGvQwDjONNnXe65BoLzGtkxOkVos-hysLffSCJA5fkPOWxwYNdcRgJZCxVq3DjviNJHekq1QIY5uwrslV5D05ggZFDDexF4tHBsl8Qr5WTrchcpdgpmHmsg1nRtdruLajqatKvgkpeUMMlzpIDtJMHk5t8PkTg9xk-Ih9al3-wZlB72nknp6fRecTZ_MgngjSxweUZtLjSiTeBawM_YDz6EPaq5_wqkqXc8366BNpT9Pu5_D-ieLUhuR2Y10ArGawtRPSB1Ju7bANoBUDafbY92RC6v3gAK6Geyel2mHnxCxPD2wiOILDw3fpzVkcHqYFnOpoWbFxzQneu7jZ0AwobPHhzcm-_QU
[loesung-8]: https://dotsixteen.de/#dot=1fVTLbttGFP2VExqIZJum6mZRQJYUyHWaheMiaAwYaJjFkLwkpxrdUedhJy4C5B-6LbrKN3jlnf4kX1LMkJJloPFGpIbnnHvO5b18n5yStCtJSq3vrOdmjHPhhNLdDTXaSGLUUjkynKTJpD2eXQpvy7ZY3xlLk1F7PMt5okRBCrU20zzp0Hky2ypMRvF5AFpSVDrIaheYMzDRKyc141ooT9M8yZPZXCmajLrz_8UUvmzzZHa6vi9bMk9CY8g8mb0L113VyaizFG5XnS9nqK7J3IpW5QmMVlHACedtnsxeYM4NFdrRZLQKLK-6ikqiEk4cLTaxHxzOnRJ2MlLy-8itwbIVZfs0tld9WyvBt8T1-r41IX_kTEZezZI0SdKk1Gxd__YwRaVLvyR22Z-ezKd3MbY2w8Fehxjsn-TcUUSf8LukuVLDwfvHxj7sCOy08KnCO7BIzrmzkomqenVN7N5I64jJDAdlG0wNUgz3MZ3hr9AcRcFqX-SHk3BUa4PhoxDQ9TbPfsfD5iBrZVURY9o3KYvjgmfTKQYDPH--xYWklly2DRsxu6STTljWGD57rL7fezw8jJjP4WcneOboo_tZsyN2mG7zTKc4xksMjjfjNsB48_AQg-0QDk5y_rx_kqTJ3lO7G3p7nOFMEnb3F61w6PcHnit0-5HhQpQtKkmYe3sTataeF2FlbL3-2spmjCsy-Pbl347w7cs_EN7erL-2yqWwWimwN70cLLXEGU5JBkrY60AIKGIIpWgbB7ferO_LxUIvl8RZzj9m-J1kg_V9QQYVGcSZgOAUN5JwHQts6Q0ZUQWVrias5CrDJUVKKFQZkngl2TpSynNDPN7xlIb7vh_BYmjJbsgs5xcZTqVzhD9oKbgiTlEJi25v4xbH5EvpottLEb8cJliqZcBnuNJYehsshQ6_JWM1dwEVNcTQgciibGsjGuKXQdyQLGIh4eto65pMQdaSIVQigHHrl9h8z6PyKdmyNbJ2nptopn-ZWZiGcyXLBa5119R50YiConhYiEvpggZJJosz7Wz24CEcMn4Vyxg9_MO5EtZS57t_fu6NjT6rDbh3UMdCrWSS3UhEv2PMFX3EhbcuztXf-KmIlwvJ8ug3kpb6z1yG1w8uzrSL3a60cRBFihvdW3pDrVkYUTvIlkGSrVguSbmYfW8PV-s7E0rV63sTmmVp4y0AjnBw8EvcnPHBQRzAvo4MI9aNOeG18asVpSB3Izabk3z4Dw
