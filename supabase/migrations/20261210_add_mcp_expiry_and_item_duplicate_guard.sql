ALTER TABLE public.mcp_access_tokens
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days');

CREATE INDEX IF NOT EXISTS mcp_access_tokens_expires_at_idx
  ON public.mcp_access_tokens (expires_at);

CREATE OR REPLACE FUNCTION public.prevent_item_duplicates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  existing_id text;
  new_link text;
  new_triplet text;
BEGIN
  IF NEW.kind IN ('apps', 'vagas') THEN
    new_link := lower(regexp_replace(regexp_replace(regexp_replace(trim(coalesce(NEW.data->>'link', '')), '^https?://', ''), '^www\\.', ''), '[?#].*$', ''));

    IF new_link <> '' THEN
      SELECT i.id INTO existing_id
      FROM public.items AS i
      WHERE i.user_id = NEW.user_id
        AND i.kind IN ('apps', 'vagas')
        AND NOT (i.user_id = NEW.user_id AND i.kind = NEW.kind AND i.id = NEW.id)
        AND lower(regexp_replace(regexp_replace(regexp_replace(trim(coalesce(i.data->>'link', '')), '^https?://', ''), '^www\\.', ''), '[?#].*$', '')) = new_link
      LIMIT 1;

      IF existing_id IS NOT NULL THEN
        RAISE EXCEPTION 'item_duplicate_link:%', existing_id USING ERRCODE = '23505';
      END IF;
    END IF;

    new_triplet := lower(regexp_replace(regexp_replace(regexp_replace(
      trim(coalesce(NEW.data->>'empresa', '')) || '|' ||
      trim(coalesce(NEW.data->>'vaga', NEW.data->>'titulo', NEW.data->>'cargo', '')) || '|' ||
      trim(coalesce(NEW.data->>'local', NEW.data->>'cidade', '')),
      '[^[:alnum:]|]+', ' ', 'g'), '\\s+', ' ', 'g'), '^ | $', '', 'g'));

    IF replace(new_triplet, '|', '') <> ''
       AND split_part(new_triplet, '|', 1) <> ''
       AND split_part(new_triplet, '|', 2) <> '' THEN
      SELECT i.id INTO existing_id
      FROM public.items AS i
      WHERE i.user_id = NEW.user_id
        AND i.kind IN ('apps', 'vagas')
        AND NOT (i.user_id = NEW.user_id AND i.kind = NEW.kind AND i.id = NEW.id)
        AND lower(regexp_replace(regexp_replace(regexp_replace(
          trim(coalesce(i.data->>'empresa', '')) || '|' ||
          trim(coalesce(i.data->>'vaga', i.data->>'titulo', i.data->>'cargo', '')) || '|' ||
          trim(coalesce(i.data->>'local', i.data->>'cidade', '')),
          '[^[:alnum:]|]+', ' ', 'g'), '\\s+', ' ', 'g'), '^ | $', '', 'g')) = new_triplet
      LIMIT 1;

      IF existing_id IS NOT NULL THEN
        RAISE EXCEPTION 'item_duplicate_company_title_location:%', existing_id USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS items_prevent_duplicates ON public.items;

CREATE TRIGGER items_prevent_duplicates
BEFORE INSERT OR UPDATE OF user_id, kind, id, data ON public.items
FOR EACH ROW EXECUTE FUNCTION public.prevent_item_duplicates();
