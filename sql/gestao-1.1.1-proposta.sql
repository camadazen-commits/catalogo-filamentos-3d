-- Proposta para validação local; não executar em produção sem aprovação.
BEGIN;
CREATE OR REPLACE FUNCTION public.cz_create_order_complete(p_customer_id bigint, p_items jsonb, p_due_date date DEFAULT NULL::date, p_notes text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_order bigint;
    v_item record;
BEGIN
    IF auth.uid() IS NULL
       OR COALESCE(public.cz_current_role(), '')
          NOT IN ('admin', 'operator')
    THEN
        RAISE EXCEPTION 'Acesso não autorizado.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.cz_customers
        WHERE id = p_customer_id
    ) THEN
        RAISE EXCEPTION 'Cliente não encontrado.';
    END IF;

    IF p_items IS NULL
       OR jsonb_typeof(p_items) <> 'array'
    THEN
        RAISE EXCEPTION 'Lista de artigos inválida.';
    END IF;

    IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
    THEN
        RAISE EXCEPTION 'Indica entre 1 e 100 artigos.';
    END IF;

    INSERT INTO public.cz_orders (
        customer_id,
        status,
        due_date,
        notes
    )
    VALUES (
        p_customer_id,
        'pending',
        p_due_date,
        p_notes
    )
    RETURNING id INTO v_order;

    FOR v_item IN
        SELECT *
        FROM jsonb_to_recordset(p_items) AS x(
            filament_id bigint,
            item_name text,
            material_name text,
            color_name text,
            quantity integer,
            unit_price numeric,
            customization text
        )
    LOOP

        IF NULLIF(btrim(v_item.item_name), '') IS NULL
           OR v_item.quantity IS NULL
           OR v_item.quantity <= 0
           OR v_item.unit_price IS NULL
           OR v_item.unit_price::text IN (
               'NaN', 'Infinity', '-Infinity'
           )
           OR v_item.unit_price < 0
           OR v_item.unit_price <>
              round(v_item.unit_price, 2)
        THEN
            RAISE EXCEPTION 'Dados de artigo inválidos.';
        END IF;

        IF v_item.filament_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.filaments f JOIN public.materials m ON m.id=f.material_id
            WHERE f.id=v_item.filament_id AND NOT f.is_archived
              AND f.color_name IS NOT DISTINCT FROM v_item.color_name
              AND m.name IS NOT DISTINCT FROM v_item.material_name
        ) THEN
            RAISE EXCEPTION 'Filamento incompatível ou arquivado.';
        END IF;
        INSERT INTO public.cz_order_items (
            order_id,
            filament_id,
            item_name,
            material_name,
            color_name,
            quantity,
            unit_price,
            customization
        )
        VALUES (
            v_order,
            v_item.filament_id,
            btrim(v_item.item_name),
            v_item.material_name,
            v_item.color_name,
            v_item.quantity,
            v_item.unit_price,
            v_item.customization
        );

    END LOOP;

    RETURN v_order;
END;
$function$;
CREATE OR REPLACE FUNCTION public.cz_guard_item_filament()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $guard$
BEGIN
 IF TG_OP = 'UPDATE' THEN
   IF ROW(NEW.filament_id,NEW.material_name,NEW.color_name) IS NOT DISTINCT FROM ROW(OLD.filament_id,OLD.material_name,OLD.color_name) THEN RETURN NEW; END IF;
 END IF;
 IF NEW.filament_id IS NULL THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.filaments f JOIN public.materials m ON m.id=f.material_id
 WHERE f.id=NEW.filament_id AND NOT f.is_archived
 AND f.color_name IS NOT DISTINCT FROM NEW.color_name AND m.name IS NOT DISTINCT FROM NEW.material_name) THEN
 RAISE EXCEPTION 'Filamento incompatível ou arquivado.';
 END IF;
 RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.cz_guard_item_filament() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cz_guard_item_filament BEFORE INSERT OR UPDATE ON public.cz_order_items
FOR EACH ROW EXECUTE FUNCTION public.cz_guard_item_filament();
COMMIT;
