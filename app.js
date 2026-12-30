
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

function oversaetMiljoer(tekst) {
  // Lister, de inderste først
  const liste = /\\begin\{(itemize|enumerate|description)\}(\[[^\]]*\])?((?:(?!\\begin\{(?:itemize|enumerate|description)\})[\s\S])*?)\\end\{\1\}/;
  while (liste.test(tekst)) {
    tekst = tekst.replace(liste, function (hele, type, valg, indhold) {
      const tag = type === "enumerate" ? "ol" : "ul";
      const punkter = indhold.split(/\\item(?![a-zA-Z])/).slice(1).map(function (punkt) {
        punkt = punkt.trim().replace(/^\[([^\]]*)\]/, "<strong>$1:</strong>");
        return "<li>" + punkt.replace(/\n\s*\n/g, " ") + "</li>";
      });
      return "\n\n<" + tag + ">" + punkter.join("") + "</" + tag + ">\n\n";
    });
  }

  tekst = tekst.replace(/\\begin\{quote\}([\s\S]*?)\\end\{quote\}/g, function (hele, indhold) {
    return "\n\n<blockquote>" + indhold.trim().replace(/\n\s*\n/g, "<br><br>") + "</blockquote>\n\n";
  });
  tekst = tekst.replace(/\\(begin|end)\{(center|figure)\}(\[[^\]]*\])?/g, "\n\n");
  tekst = tekst.replace(/\\caption\{([^}]*)\}/g, "\n\nFigurtekst: $1\n\n");

  // Alt, der er tilbage, kender appen ikke
  tekst = tekst.replace(/\\begin\{([^}]*)\}/g, "\n\n[Miljøet $1 understøttes ikke. Start.]\n\n");
  tekst = tekst.replace(/\\end\{([^}]*)\}/g, "\n\n[Slut på $1.]\n\n");
  return tekst;
}

function oversaet(tekst) {
  const ordret = [];
  tekst = tekst.replace(/\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}/g, function (hele, indhold) {
    ordret.push("<pre>" + sikker(indhold) + "</pre>");
    return "\n\n¤¤" + (ordret.length - 1) + "¤¤\n\n";
  });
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

  tekst = tekst.replace(/\\begin\{(align|gather|multline|equation)\*?\}([\s\S]*?)\\end\{\1\*?\}/g, function (hele, miljoe, indhold) {
    if (miljoe === "align") indhold = "\\begin{aligned}" + indhold + "\\end{aligned}";
    if (miljoe === "gather" || miljoe === "multline") indhold = "\\begin{gathered}" + indhold + "\\end{gathered}";
    return "$$" + indhold + "$$";
  });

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
    tekst = tekst.replace(/\\&amp;/g, "&#38;").replace(/\\([%$#_{}])/g, function (hele, tegn) {
      return "&#" + tegn.charCodeAt(0) + ";";
    });
  // Fjern kommandoer, der ikke skal vises
  tekst = tekst.replace(/\\(title|author|date)\{[^}]*\}/g, "");
  tekst = tekst.replace(/\\(maketitle|noindent|bigskip)/g, "");

  // Oversæt overskrifter, fed skrift og skillelinjer
  tekst = tekst.replace(/\\section\*?\{([^}]*)\}/g, "\n\n<h2>$1</h2>\n\n");
  tekst = tekst.replace(/\\subsection\*?\{([^}]*)\}/g, "\n\n<h3>$1</h3>\n\n");
      const format = /\\(textbf|textit|emph|underline)\{([^{}]*)\}/;
    const tags = { textbf: "strong", textit: "em", emph: "em", underline: "u" };
    while (format.test(tekst)) {
      tekst = tekst.replace(format, function (hele, navn, indhold) {
        return "<" + tags[navn] + ">" + indhold + "</" + tags[navn] + ">";
      });
    }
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

  tekst = oversaetMiljoer(tekst);
      tekst = tekst.replace(/\\\\(\[[^\]]*\])?|\\newline(?![a-zA-Z])/g, "<br>");
    tekst = tekst.replace(/\\par(?![a-zA-Z])/g, "\n\n");
    tekst = tekst.replace(/\\newpage(?![a-zA-Z])/g, "");
  // En tom linje giver et nyt afsnit
  const html = tekst.split(/\n\s*\n/)
    .map(function (del) { return del.trim(); })
    .filter(function (del) { return del !== ""; })
    .map(function (del) {
      if (/^(<h|<table|<ul|<ol|<blockquote|¤)/.test(del)) return del;
      return "<p>" + del + "</p>";
    })
    .join("");

  // Sæt formlerne ind igen
  return html
    .replace(/@@(\d+)@@/g, function (hele, nummer) { return formler[nummer]; })
    .replace(/¤¤(\d+)¤¤/g, function (hele, nummer) { return ordret[nummer]; });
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
    const filnavn = blok.titel.replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim();
  link.download = (filnavn || "resultat") + ".html";
  link.click();
});

// Gem en kladde, mens der skrives
kilde.addEventListener("input", function () {
  try {
    localStorage.setItem("kladde", kilde.value);
  } catch (fejl) {
    document.getElementById("status").textContent = "Kladden kunne ikke gemmes.";
  }
});

// Hent kladden, når siden åbnes
try {
  const kladde = localStorage.getItem("kladde");
  if (kladde) {
    kilde.value = kladde;
    document.getElementById("status").textContent = "Din kladde er hentet.";
  }
} catch (fejl) {
  document.getElementById("status").textContent = "Kladden kunne ikke hentes.";
}

// Åbn en .tex-fil i skrivefeltet
document.getElementById("texfil").addEventListener("change", async function () {
  const fil = this.files[0];
  if (!fil) return;

  if (kilde.value.trim() === "" || confirm("Vil du erstatte teksten i skrivefeltet?")) {
    kilde.value = await fil.text();
    kilde.dispatchEvent(new Event("input"));
    document.getElementById("status").textContent = "Åbnede " + fil.name;
  }

  this.value = "";
});