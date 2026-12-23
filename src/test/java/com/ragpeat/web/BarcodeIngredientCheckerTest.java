package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import com.ragpeat.web.BarcodeIngredientChecker.Result;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class BarcodeIngredientCheckerTest {

    private static Result check(String ingredients) {
        return BarcodeIngredientChecker.check(ingredients, List.of());
    }

    @Test
    void usGuideDoesNotRecommendProductsRejectedByTheScanner() throws Exception {
        var catalog = new ClassPathResource("static/productos/catalogo-us.json");
        var categories = JsonMapper.builder().build().readTree(catalog.getContentAsByteArray()).required("categories");
        Set<String> codes = new HashSet<>();
        for (var category : categories) {
            if ("libros".equals(category.required("id").asText())) continue;
            for (var item : category.required("products")) {
                var variants = item.path("variants");
                if (variants.isEmpty()) {
                    checkReference(item, codes);
                } else {
                    assertThat(variants.get(0).required("code")).isEqualTo(item.required("code"));
                    Set<JsonNode> stores = new HashSet<>();
                    for (var variant : variants) {
                        checkReference(variant, codes);
                        variant.required("stores").forEach(stores::add);
                    }
                    assertThat((Iterable<JsonNode>) item.required("stores"))
                            .as("Stores for %s", item.path("name")).containsExactlyInAnyOrderElementsOf(stores);
                }
            }
        }
    }

    private static void checkReference(JsonNode product, Set<String> codes) {
        String code = product.required("code").asText();
        String key = code.matches("[0-9]{12,14}") ? "0".repeat(14 - code.length()) + code : code;
        assertThat(codes.add(key)).as("Duplicate scanner code %s", code).isTrue();
        var result = check(product.required("ingredients").asText());
        assertThat(result.verdict()).as("%s: %s", product.path("name"), result.matches()).isEqualTo("clean_candidate");
    }

    @Test
    void cleanIngredientsRemovesAllergenUnderscoresAndTidiesSpaces() {
        assertThat(BarcodeIngredientChecker.cleanIngredients("Nata ( _leche_ ) ,\n  sal  ."))
                .isEqualTo("Nata (leche), sal.");
        assertThat(BarcodeIngredientChecker.cleanIngredients(null)).isEmpty();
    }

    @Test
    void namesLabelMatchesWithoutQuotingTracesOrTruncatingStems() {
        var result = check("Sin conservantes. Café, almidón modificado, carragenanos y aceite de girasol. Puede contener soja.");
        assertThat(result.matches()).containsExactlyInAnyOrder("almidón modificado", "carragenanos", "aceite de girasol");
        assertThat(check("Milk. May contain sunflower oil.").matches()).isEmpty();
        assertThat(BarcodeIngredientChecker.check("", List.of("en:e407")).matches()).containsExactly("E407");
        assertThat(check("Sugar, sunflower oil, soy lecithin").matches()).containsExactly("sunflower oil", "soy lecithin");
    }

    @Test
    void emptyOrMissingIngredientsAreUnknown() {
        assertThat(check(null).verdict()).isEqualTo("unknown");
        assertThat(check("  ").verdict()).isEqualTo("unknown");
        assertThat(check("").flags()).isEmpty();
    }

    @Test
    void simpleRecipeIsACleanCandidate() {
        Result result = check("Leche entera pasteurizada de vaca, nata, sal y aceite de oliva virgen extra.");
        assertThat(result.verdict()).isEqualTo("clean_candidate");
        assertThat(result.flags()).isEmpty();
    }

    @Test
    void oliveOilAndSunflowerLecithinAreNotSeedOilOrSoyEmulsifier() {
        assertThat(check("Harina, aceite de oliva, lecitina de girasol.").verdict()).isEqualTo("clean_candidate");
    }

    @Test
    void vegetableOilInSingularIsFlaggedLikeInPlural() {
        var nutella = check("Azúcar, ACEITE VEGETAL, avellanas 13%, cacao desgrasado 7,4%, leche desnatada en polvo 6,6%.");
        assertThat(nutella.verdict()).isEqualTo("avoid");
        assertThat(nutella.flags()).containsExactly("Aceite de semillas o palma");
        assertThat(nutella.matches()).containsExactly("ACEITE VEGETAL");
        assertThat(check("Harina, grasa vegetal, sal").verdict()).isEqualTo("avoid");
        assertThat(check("Harina, aceites vegetales, sal").verdict()).isEqualTo("avoid");
        assertThat(check("Harina, grasas vegetales (coco, palma)").verdict()).isEqualTo("avoid");
    }

    @Test
    void vegetableFatNamedAsCoconutOliveOrCocoaIsNotSeedOil() {
        assertThat(check("Azúcar, grasa vegetal de coco, cacao").verdict()).isEqualTo("clean_candidate");
        assertThat(check("Patata, aceite vegetal (oliva 30 %), sal").verdict()).isEqualTo("clean_candidate");
        assertThat(check("Azúcar, grasa vegetal de coco y maíz").verdict()).isEqualTo("avoid");
    }

    @Test
    void sixFamiliesAreDetected() {
        assertThat(check("Azúcar, aceite de girasol alto oleico").flags()).containsExactly("Aceite de semillas o palma");
        assertThat(check("Leche, carragenanos, sal").flags()).containsExactly("Carragenanos o gomas espesantes");
        assertThat(check("Harina, emulgente (E-471)").flags())
                .containsExactly("Emulgentes industriales (E-471/472/481 o lecitina de soja)");
        assertThat(check("Agua, aspartamo, acidulante").flags())
                .containsExactly("Edulcorantes artificiales o jarabe glucosa-fructosa");
        assertThat(check("Jamón, sal, conservador: nitrito sódico").flags())
                .containsExactly("Conservantes, nitritos, fosfatos o glutamato");
        assertThat(check("Leche, almidón modificado").flags()).containsExactly("Almidón modificado o hierro añadido");
    }

    @Test
    void severalFamiliesGiveSeveralFlagsWithoutDuplicates() {
        Result result = check("Aceite de palma, aceite de girasol, goma xantana, glutamato monosódico");
        assertThat(result.verdict()).isEqualTo("avoid");
        assertThat(result.flags()).containsExactly("Aceite de semillas o palma", "Carragenanos o gomas espesantes",
                "Conservantes, nitritos, fosfatos o glutamato");
    }

    @Test
    void tracesAndNegationsDoNotCount() {
        assertThat(check("Leche. Puede contener trazas de soja y aceite de girasol.").verdict()).isEqualTo("clean_candidate");
        assertThat(check("Tomate, sal. Sin conservantes, sin colorantes, sin aceite de palma, sin gluten.").verdict())
                .isEqualTo("clean_candidate");
    }

    @Test
    void additiveTagsFromOpenFoodFactsAlsoFlag() {
        Result result = BarcodeIngredientChecker.check("Leche y sal", List.of("en:e407", "en:e202"));
        assertThat(result.verdict()).isEqualTo("avoid");
        assertThat(result.flags()).containsExactly("Carragenanos o gomas espesantes", "Conservantes, nitritos, fosfatos o glutamato");
        assertThat(BarcodeIngredientChecker.check("", List.of("en:e471")).verdict()).isEqualTo("avoid");
    }

    @Test
    void additiveCodesDoNotMatchInsideOtherNumbers() {
        assertThat(check("Lote E2500 de azúcar y sal").verdict()).isEqualTo("clean_candidate");
        assertThat(check("Agua, E 211").flags()).containsExactly("Conservantes, nitritos, fosfatos o glutamato");
    }

    @Test
    void englishLabelsAreChecked() {
        Result bad = check("Water, canola oil, guar gum, high-fructose corn syrup, reduced iron, polysorbate 80, sodium nitrite");
        assertThat(bad.verdict()).isEqualTo("avoid");
        assertThat(bad.flags()).containsExactly("Aceite de semillas o palma", "Carragenanos o gomas espesantes",
                "Emulgentes industriales (E-471/472/481 o lecitina de soja)", "Edulcorantes artificiales o jarabe glucosa-fructosa",
                "Conservantes, nitritos, fosfatos o glutamato", "Almidón modificado o hierro añadido");
        Result clean = check("Whole milk, cream, salt. May contain soy. May contain traces of sesame and sunflower.");
        assertThat(clean.verdict()).isEqualTo("clean_candidate");
        assertThat(clean.flags()).isEmpty();
    }

    @Test
    void englishNegationsLocalizationUnicodeAndCatalogImages() throws Exception {
        assertThat(check("Whole milk. No seed oils, preservative-free, without carrageenan.").verdict())
                .isEqualTo("clean_candidate");
        assertThat(check("Sugar, sunflower oil").verdict()).isEqualTo("avoid");
        assertThat(check("Cacao, sunflower lecithin").verdict()).isEqualTo("clean_candidate");

        Result nfd = check("Agua, almido\u0301n modificado, aceite de colza.");
        assertThat(nfd.verdict()).isEqualTo("avoid");
        assertThat(nfd.flags()).containsExactlyInAnyOrder(
                "Aceite de semillas o palma", "Almidón modificado o hierro añadido");

        Result localized = BarcodeIngredientChecker.check("Water, canola oil, guar gum", List.of(), true);
        assertThat(localized.flags()).containsExactly("Seed oil or palm oil", "Carrageenan or thickening gums");

        var mapper = JsonMapper.builder().build();
        for (String catalogName : List.of("catalogo-es.json", "catalogo-us.json")) {
            var categories = mapper.readTree(new ClassPathResource("static/productos/" + catalogName).getContentAsByteArray())
                    .required("categories");
            for (var category : categories) {
                for (var item : category.required("products")) {
                    for (var node : item.path("variants").isEmpty() ? List.of(item) : item.path("variants")) {
                        String img = node.path("image").asText("");
                        if (img.startsWith("/productos/img/")) {
                            assertThat(new ClassPathResource("static" + img).exists())
                                    .as("%s image %s", catalogName, img).isTrue();
                        }
                    }
                }
            }
        }
    }
}
