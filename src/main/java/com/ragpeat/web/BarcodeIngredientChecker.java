package com.ragpeat.web;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Revisa el texto de ingredientes de un producto con las mismas reglas de la guía: aceites de semillas y palma, gomas
 * espesantes, emulgentes industriales, edulcorantes artificiales, conservantes y almidón modificado o hierro añadido.
 * Es determinista y no usa red: la misma etiqueta da siempre el mismo veredicto.
 */
final class BarcodeIngredientChecker {

    record Result(String verdict, List<String> flags, List<String> matches) {}

    private record Family(String labelEs, String labelEn, Pattern text, Set<String> tags) {
        String label(boolean en) {
            return en ? labelEn : labelEs;
        }
    }

    private static final int FLAGS = Pattern.CASE_INSENSITIVE;

    private static final List<Pattern> NOISE = List.of(
            Pattern.compile("may\\s+contain[^.;\\n]*", FLAGS),
            Pattern.compile("traces\\s+of[^.;\\n]*", FLAGS),
            Pattern.compile("puede\\s+contener\\s+trazas\\s+de[^.;\\n]*", FLAGS),
            Pattern.compile("puede\\s+contener[^.;\\n]*", FLAGS),
            Pattern.compile("trazas\\s+de[^.;\\n]*", FLAGS),
            Pattern.compile("sin\\s+(?:azucar(?:es)?\\s+anadid[oa]s?|conservantes?|conservadores?|colorantes?|estabilizantes?"
                    + "|espesantes?|emulgentes?|aditivos?|aceite\\s+de\\s+palma|palma|soja|lecitina|nitritos?|nitratos?"
                    + "|fosfatos?|gluten|lactosa)", FLAGS),
            Pattern.compile("\\bno\\s+(?:added\\s+)?(?:nitrites?(?:\\s+or\\s+nitrates?)?|nitrates?|preservatives?"
                    + "|artificial\\s+(?:sweeteners?|flavou?rs?|colou?rs?)|seed\\s+oils?|palm\\s+oil"
                    + "|soy(?:\\s+lecithin)?|carrageenan|gums?|\\bmsg\\b|added\\s+iron"
                    + "|high[- ]fructose\\s+corn\\s+syrup|hfcs)(?:\\s+added)?", FLAGS),
            Pattern.compile("\\b(?:palm\\s+oil|nitrite|nitrate|preservative|soy|carrageenan|gum|msg|seed\\s+oil)[- ]free\\b", FLAGS),
            Pattern.compile("\\bwithout\\s+(?:preservatives?|nitrites?|nitrates?|palm\\s+oil|soy\\s+lecithin|carrageenan|gums?|artificial\\s+sweeteners?)", FLAGS));

    /** "Aceite vegetal" sin más suele ser de semillas; si la etiqueta dice que es solo de coco, oliva o cacao, no cuenta. */
    private static final String NAMED_GOOD_FAT = "(?!\\s*\\(\\s*(?:de\\s+)?(?:coco|oliva|cacao)[\\s\\d.,%]*\\)"
            + "|\\s+de\\s+(?:coco|oliva|cacao)\\b(?!\\s+[ye]\\s))";

    private static final List<Family> FAMILIES = List.of(
            new Family("Aceite de semillas o palma", "Seed oil or palm oil", Pattern.compile(
                    "aceite\\s+de\\s+girasol|(?<!lecitina de )girasol|sunflower\\s+oil|tournesol|colza|nabina|rapeseed|canola"
                            + "|aceite\\s+de\\s+soja|soybean\\s+oil|aceite\\s+de\\s+maiz|corn\\s+oil|aceite\\s+de\\s+palma"
                            + "|grasas?(?:\\s+vegetal(?:es)?)?\\s+de\\s+palma|\\bpalma\\b|\\bpalmiste\\b|palm\\s+oil"
                            + "|(?:aceites?|grasas?)\\s+vegetal(?:es)?" + NAMED_GOOD_FAT + "|algodon|cartamo|margarina", FLAGS), Set.of()),
            new Family("Carragenanos o gomas espesantes", "Carrageenan or thickening gums", Pattern.compile(
                    "carragen|" + e("407a?|412|415|410|414|417|418|466|460") + "|goma\\s+guar|goma\\s+xant|goma\\s+garrofin"
                            + "|goma\\s+arabiga|goma\\s+tara|goma\\s+gellan|carboximetilcelulosa|celulosa\\s+microcristalina", FLAGS),
                    Set.of("en:e407", "en:e407a", "en:e410", "en:e412", "en:e414", "en:e415", "en:e417", "en:e418", "en:e460",
                            "en:e466")),
            new Family("Emulgentes industriales (E-471/472/481 o lecitina de soja)", "Industrial emulsifiers (E-471/472/481 or soy lecithin)", Pattern.compile(
                    "mono\\s*y\\s*digliceridos|" + e("471|472[a-e]?|476|481|433|435") + "|poliglicerol|polisorbat"
                            + "|lecitina\\s+de\\s+soja|soy(?:a)?\\s+lecithin", FLAGS),
                    Set.of("en:e471", "en:e472", "en:e472a", "en:e472b", "en:e472c", "en:e472e", "en:e476", "en:e481", "en:e433",
                            "en:e435")),
            new Family("Edulcorantes artificiales o jarabe glucosa-fructosa", "Artificial sweeteners or high-fructose corn syrup", Pattern.compile(
                    "aspartamo|acesulfamo|sucralosa|sacarina|ciclamato|maltitol|sorbitol|" + e("950|951|952|954|955|965|420")
                            + "|jarabe\\s+de\\s+glucosa[\\s-]y[\\s-]fructosa|jarabe\\s+de\\s+maiz", FLAGS),
                    Set.of("en:e950", "en:e951", "en:e952", "en:e954", "en:e955", "en:e965", "en:e420")),
            new Family("Conservantes, nitritos, fosfatos o glutamato", "Preservatives, nitrites, phosphates or MSG", Pattern.compile(
                    "nitrito|nitrato|sorbato|acido\\s+sorbico|benzoato|propionato|metabisulfito|sulfito|fosfato|difosfato"
                            + "|polifosfato|glutamato|\\bedta\\b|" + e("249|250|251|252|200|202|211|282|22[0-8]|339|450|451|452|621|385"),
                    FLAGS),
                    Set.of("en:e249", "en:e250", "en:e251", "en:e252", "en:e200", "en:e202", "en:e211", "en:e282", "en:e220",
                            "en:e221", "en:e222", "en:e223", "en:e224", "en:e225", "en:e226", "en:e227", "en:e228", "en:e339",
                            "en:e450", "en:e451", "en:e452", "en:e621", "en:e385")),
            new Family("Almidón modificado o hierro añadido", "Modified starch or added iron", Pattern.compile(
                    "almidon\\s+modific|almidon\\s+transform|fumarato\\s+ferroso|sulfato\\s+ferroso|hierro\\s+elemental"
                            + "|hierro\\s+reducido", FLAGS), Set.of()));

    private static final List<Pattern> ENGLISH = List.of(
            Pattern.compile("safflower|cottonseed|vegetable\\s+oil|vegetable\\s+fat|shortening|margarine"
                    + "|sunflower(?!\\s+lecithin)|rapeseed|soybean\\s+oil|soy\\s+oil|grapeseed\\s+oil|rice\\s+bran\\s+oil"
                    + "|peanut\\s+oil|sesame\\s+oil|palm\\s+(?:kernel\\s+)?oil", FLAGS),
            Pattern.compile("carrageenan|guar\\s+gum|xanthan\\s+gum|locust\\s+bean\\s+gum|carob\\s+bean\\s+gum|gum\\s+arabic|acacia\\s+gum|gellan\\s+gum|tara\\s+gum|cellulose\\s+gum|carboxymethyl\\s*cellulose|microcrystalline\\s+cellulose", FLAGS),
            Pattern.compile("mono-?\\s*(?:and|&)\\s*diglycerides|polysorbate|polyglycerol|soy(?:a)?\\s+lecithin", FLAGS),
            Pattern.compile("aspartame|acesulfame|sucralose|saccharin|cyclamate|high[- ]fructose\\s+corn\\s+syrup|corn\\s+syrup|glucose[- ]fructose\\s+syrup", FLAGS),
            Pattern.compile("nitrite|nitrate|sorbate|sorbic\\s+acid|benzoate|propionate|metabisulfite|metabisulphite|sulfite|sulphite|phosphate|monosodium\\s+glutamate|\\bmsg\\b", FLAGS),
            Pattern.compile("modified\\s+(?:food\\s+|corn\\s+|tapioca\\s+|potato\\s+)?starch|ferrous\\s+(?:fumarate|sulfate|sulphate)|reduced\\s+iron|elemental\\s+iron", FLAGS));

    private BarcodeIngredientChecker() {}

    private static String e(String codes) {
        return "(?<![a-z0-9])e[- ]?(?:" + codes + ")(?![0-9a-z])";
    }

    /** Quita los guiones bajos de alérgenos de Open Food Facts y deja espacios y puntuación limpios. */
    static String cleanIngredients(String raw) {
        if (raw == null) {
            return "";
        }
        String text = Normalizer.normalize(raw, Normalizer.Form.NFC)
                .replaceAll("_([^_]+)_", "$1").replace("_", "");
        text = text.replaceAll("\\s+", " ").trim();
        text = text.replaceAll("\\s+([,.;:)])", "$1").replaceAll("\\(\\s+", "(");
        return text;
    }

    private static String fold(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
    }

    static Result check(String rawIngredients, List<String> additiveTags) {
        return check(rawIngredients, additiveTags, false);
    }

    static Result check(String rawIngredients, List<String> additiveTags, boolean en) {
        String text = cleanIngredients(rawIngredients);
        List<String> tags = additiveTags == null ? List.of() : additiveTags;
        if (text.isEmpty() && tags.isEmpty()) {
            return new Result("unknown", List.of(), List.of());
        }
        String folded = fold(text);
        for (Pattern noise : NOISE) {
            // Preserve offsets so a match can be quoted directly from the original label.
            folded = noise.matcher(folded).replaceAll(m -> " ".repeat(m.end() - m.start()));
        }
        String source = folded.length() == text.length() ? text : folded;
        Set<String> flags = new LinkedHashSet<>();
        Set<String> matches = new LinkedHashSet<>();
        for (int i = 0; i < FAMILIES.size(); i++) {
            Family family = FAMILIES.get(i);
            boolean foundInText = false;
            for (Pattern pattern : List.of(family.text(), ENGLISH.get(i))) {
                var matcher = pattern.matcher(folded);
                while (matcher.find()) {
                    flags.add(family.label(en));
                    // A few rules intentionally match stems ("carragen", "almidon modific").
                    int start = matcher.start(), end = matcher.end();
                    while (start > 0 && Character.isLetter(folded.charAt(start - 1))) start--;
                    while (end < folded.length() && Character.isLetter(folded.charAt(end))) end++;
                    String phrase = source.substring(start, end);
                    if (matches.size() < 12 && matches.stream().noneMatch(other -> other.contains(phrase))) {
                        matches.removeIf(phrase::contains);
                        matches.add(phrase);
                    }
                    foundInText = true;
                }
            }
            for (String tag : tags) {
                if (tag != null && family.tags().contains(tag.toLowerCase(Locale.ROOT))) {
                    flags.add(family.label(en));
                    if (!foundInText) matches.add(tag.substring(3).toUpperCase(Locale.ROOT));
                }
            }
        }
        if (!flags.isEmpty()) {
            return new Result("avoid", new ArrayList<>(flags), List.copyOf(matches));
        }
        return new Result(text.isEmpty() ? "unknown" : "clean_candidate", List.of(), List.of());
    }
}
