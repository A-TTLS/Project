-- ============================================================================
-- CalorieSnap · Cleanup translated Chinese annotations in existing logs
-- Optional one-time SQL script for Supabase SQL Editor.
--
-- Removes parenthesized Chinese translations attached to English/romanized
-- food names (e.g. "Just logged Banana (香蕉) for snacks..." ->
-- "Just logged Banana for snacks..."), while keeping rows untouched if the
-- user wrote their description/name in Chinese outside the parentheses.
-- ============================================================================

UPDATE public.social_posts
SET caption = regexp_replace(
  btrim(
    regexp_replace(
      caption,
      '\s*[（(]\s*[^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]',
      ' ',
      'g'
    )
  ),
  '\s{2,}',
  ' ',
  'g'
)
WHERE caption IS NOT NULL
  AND caption ~ '[（(][^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]'
  AND regexp_replace(
        caption,
        '\s*[（(]\s*[^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]',
        '',
        'g'
      ) !~ '[\u4e00-\u9fff\u3400-\u4dbf]';

UPDATE public.meals
SET name = regexp_replace(
  btrim(
    regexp_replace(
      name,
      '\s*[（(]\s*[^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]',
      ' ',
      'g'
    )
  ),
  '\s{2,}',
  ' ',
  'g'
)
WHERE name IS NOT NULL
  AND name ~ '[（(][^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]'
  AND regexp_replace(
        name,
        '\s*[（(]\s*[^()（）]*[\u4e00-\u9fff\u3400-\u4dbf][^()（）]*[)）]',
        '',
        'g'
      ) !~ '[\u4e00-\u9fff\u3400-\u4dbf]';
