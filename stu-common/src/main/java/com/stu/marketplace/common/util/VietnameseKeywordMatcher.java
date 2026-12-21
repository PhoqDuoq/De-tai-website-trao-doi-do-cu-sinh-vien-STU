package com.stu.marketplace.common.util;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Smart Vietnamese forbidden-keyword matcher:
 * Catches accented and unaccented bypasses without false positives like "bảng giá" vs "bằng giả".
 */
public final class VietnameseKeywordMatcher {

    private static final Pattern COMBINING_MARKS = Pattern.compile("[\\u0300-\\u036f]");
    private static final Pattern VN_DIACRITIC = Pattern.compile(
            "[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern NON_WORD_SPLIT = Pattern.compile(
            "[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ_]+",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private VietnameseKeywordMatcher() {}

    public static String normalizeVietnamese(String input) {
        if (input == null) return "";
        String lower = input.toLowerCase();
        String nfd = Normalizer.normalize(lower, Normalizer.Form.NFD);
        return COMBINING_MARKS.matcher(nfd).replaceAll("").replace('đ', 'd');
    }

    public static boolean matches(String text, String keyword) {
        if (text == null || keyword == null) return false;
        String rawLower = text.toLowerCase().replaceAll("\\s+", " ");
        String kwLower = keyword.toLowerCase().replaceAll("\\s+", " ").trim();
        if (kwLower.isEmpty()) return false;
        if (rawLower.contains(kwLower)) return true;

        String normKw = normalizeVietnamese(kwLower);
        List<String> rawWords = Arrays.stream(NON_WORD_SPLIT.split(rawLower))
                .filter(s -> !s.isEmpty())
                .toList();
        List<String> kwWords = Arrays.stream(normKw.split("\\s+"))
                .filter(s -> !s.isEmpty())
                .toList();
        if (kwWords.isEmpty() || rawWords.size() < kwWords.size()) return false;

        for (int i = 0; i <= rawWords.size() - kwWords.size(); i++) {
            List<String> slice = rawWords.subList(i, i + kwWords.size());
            String normSlice = String.join(" ", slice.stream().map(VietnameseKeywordMatcher::normalizeVietnamese).toList());
            String rawSlice = String.join(" ", slice);
            if (normSlice.equals(normKw) && !VN_DIACRITIC.matcher(rawSlice).find()) {
                return true;
            }
        }
        return false;
    }
}
