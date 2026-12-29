
  const kilde = document.getElementById("kilde");
  const knap = document.getElementById("knap");
  let vindue = null;
  let ur = null;
  const filer = {};
  const filvaelger = document.getElementById("filvaelger");

  filvaelger.addEventListener("change", async function () {
    for (const fil of filvaelger.files) {
      const navn = fil.name.normalize();
      if (fil.type.startsWith("image/")) {
        filer[navn] = await new Promise(function (klar) {
          const laeser = new FileReader();
          laeser.onload = function () { klar(laeser.result); };
          laeser.readAsDataURL(fil);
        });
      } else {
        filer[navn] = await fil.text();
      }
    }
    document.getElementById("status").textContent = "Indlæst: " + Object.keys(filer).join(", ");
    opdater();
  });

  function lavTabel(indhold) {
    const raekker = indhold.replace(/\\hline/g, "")
      .split("\\\\")
      .map(function (raekke) { return raekke.trim(); })
      .filter(function (raekke) { return raekke !== ""; });

    let html = '<table border="1">';
    raekker.forEach(function (raekke, r) {
      html += "<tr>";
      raekke.split("&amp;").forEach(function (celle, k) {
        if (r === 0) {
          html += '<th scope="col">' + celle.trim() + "</th>";
        } else if (k === 0) {
          html += '<th scope="row">' + celle.trim() + "</th>";
        } else {
          html += "<td>" + celle.trim() + "</td>";
        }
      });
      html += "</tr>";
    });
    return html + "</table>";
  }
    function oversaet(tekst) {
    // Fjern kommentarer
    tekst = tekst.replace(/\\input\{([^}]*)\}/g, function (hele, filnavn) {
      const navn = filnavn.normalize();
      return filer[navn] || filer[navn + ".tex"] || "[Mangler filen " + navn + "]";
    });
    tekst = tekst.replace(/(^|[^\\])%.*$/gm, "$1");

    // Brug kun indholdet mellem begin og end document
    const start = tekst.indexOf("\\begin{document}");
    if (start !== -1) tekst = tekst.slice(start + "\\begin{document}".length);
    const slut = tekst.indexOf("\\end{document}");
    if (slut !== -1) tekst = tekst.slice(0, slut);

    // Tag formlerne ud, oversæt dem, og sæt et mærke i stedet
    const formler = [];
    tekst = tekst.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|(?<!\\)\$([^$]+?)\$/g, function (hele, a, b, c) {
      const blok = c === undefined;
      let latex = a || b || c;
      latex = latex.replace(/(\d),(\d)/g, "$1{,}$2"); // dansk decimalkomma
      formler.push(temml.renderToString(latex, { displayMode: blok, throwOnError: false }));
      const maerke = "@@" + (formler.length - 1) + "@@";
      return blok ? "\n\n" + maerke + "\n\n" : maerke;
    });

    // Gør tegnene sikre at vise på en webside
    tekst = tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // Fjern kommandoer, der ikke skal vises
    tekst = tekst.replace(/\\(title|author|date)\{[^}]*\}/g, "");
    tekst = tekst.replace(/\\(maketitle|noindent|bigskip)/g, "");

    // Oversæt overskrifter, fed skrift og skillelinjer
    tekst = tekst.replace(/\\section\*?\{([^}]*)\}/g, "\n\n<h2>$1</h2>\n\n");
    tekst = tekst.replace(/\\subsection\*?\{([^}]*)\}/g, "\n\n<h3>$1</h3>\n\n");
    tekst = tekst.replace(/\\textbf\{([^}]*)\}/g, "<strong>$1</strong>");
    tekst = tekst.replace(/\\rule\{[^}]*\}\{[^}]*\}/g, "\n\n<hr>\n\n");
    tekst = tekst.replace(/\\(begin|end)\{table\}(\[[^\]]*\])?/g, "");
    tekst = tekst.replace(/\\centering/g, "");
    tekst = tekst.replace(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, function (hele, indhold) {
      return "\n\n" + lavTabel(indhold) + "\n\n";
    });
    
    // Vis billeder, hvis de findes, ellers vis en fejlmeddelelse
    tekst = tekst.replace(/\\includegraphics(\[[^\]]*\])?\{([^}]*)\}/g, function (hele, valg, filnavn) {
      const navn = filnavn.normalize();
      const fundet = (valg || "").match(/alt=\{([^}]*)\}/);
      const beskrivelse = fundet ? fundet[1].replace(/"/g, "&quot;") : "Billede uden beskrivelse: " + navn;
      if (!filer[navn]) return "[Mangler billedet " + navn + ". " + beskrivelse + "]";
      return '<img src="' + filer[navn] + '" alt="' + beskrivelse + '" style="max-width: 100%">';
    });

    // En tom linje giver et nyt afsnit
    const html = tekst.split(/\n\s*\n/)
      .map(function (del) { return del.trim(); })
      .filter(function (del) { return del !== ""; })
      .map(function (del) {
        if (del.startsWith("<h") || del.startsWith("<table")) return del;
        return "<p>" + del + "</p>";
      })
      .join("");

    // Sæt formlerne ind igen
    return html.replace(/@@(\d+)@@/g, function (hele, nummer) { return formler[nummer]; });
  }

    function felt(tekst, navn) {
  const fundet = tekst.match(new RegExp("\\\\" + navn + "\\{([^}]*)\\}"));
  return fundet ? fundet[1].trim() : null;
}

function sikker(tekst) {
  return tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function lavTitelblok(tekst) {
  tekst = tekst.replace(/(^|[^\\])%.*$/gm, "$1");
  if (!tekst.includes("\\maketitle")) return { titel: "", html: "" };

  const titel = felt(tekst, "title") || "";
  const forfatter = felt(tekst, "author") || "";
  let dato = felt(tekst, "date");
  if (dato === null) dato = "\\today";

  const idag = new Date().toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });
  dato = dato.replace(/\\today/g, idag);

  let html = "";
  if (titel) html += "<h1>" + sikker(titel) + "</h1>";
  if (forfatter) html += "<p>" + sikker(forfatter) + "</p>";
  if (dato) html += "<p>" + sikker(dato) + "</p>";
  return { titel: titel, html: html };
}

function opdater() {
  if (!vindue || vindue.closed) return;
  const blok = lavTitelblok(kilde.value);
  vindue.document.title = blok.titel || "Resultat";
  vindue.document.getElementById("resultat").innerHTML = blok.html + oversaet(kilde.value);
}

knap.addEventListener("click", function () {
  vindue = window.open("", "resultat", "width=700,height=800");
  if (!vindue) return;
  vindue.document.open();
  vindue.document.write('<!DOCTYPE html><html lang="da"><head><meta charset="UTF-8"><title>Resultat</title></head><body><div id="resultat"></div></body></html>');
  vindue.document.close();
  opdater();
});

kilde.addEventListener("input", function () {
  clearTimeout(ur);
  ur = setTimeout(opdater, 1000);
});

document.getElementById("gem").addEventListener("click", function () {
  const blok = lavTitelblok(kilde.value);
  const side = '<!DOCTYPE html><html lang="da"><head><meta charset="UTF-8"><title>'
    + sikker(blok.titel || "Resultat") + '</title></head><body>'
    + blok.html + oversaet(kilde.value)
    + "</body></html>";

  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([side], { type: "text/html" }));
  link.download = "resultat.html";
  link.click();
});