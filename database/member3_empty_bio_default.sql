-- Member 3 · New accounts start with an empty bio.
--
-- profiles.bio used to default to 'Uni life, good food & little wins', so every
-- new user showed the same sentence on their profile. Now it stays empty until
-- the user writes one; the profile hides an empty bio and Edit Profile shows a
-- hint instead.
--
-- Only new accounts are affected. Existing bios, including ones that still have
-- the old default sentence, are left as they are.
--
-- Safe to run more than once.

alter table public.profiles alter column bio drop default;
