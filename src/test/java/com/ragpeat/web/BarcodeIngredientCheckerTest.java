package com.ragpeat.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import com.ragpeat.web.BarcodeIngredientChecker.Result;
import org.junit.jupiter.api.Test;

class BarcodeIngredientCheckerTest {

    private static Result check(String ingredients) {
        return BarcodeIngredientChecker.check(ingredients, List.of());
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
}
