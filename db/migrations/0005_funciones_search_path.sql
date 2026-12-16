-- DEV-15 A3: el Security Advisor de Supabase (staging) marca function_search_path_mutable en las dos funciones
-- de trigger. No son SECURITY DEFINER y nadie fuera del dueño puede ejecutarlas, pero se fija igual: con
-- search_path vacío, toda referencia tiene que ir calificada (ya lo está: academy.intents).
alter function academy.reject_update() set search_path = '';
alter function academy.require_confirmed_intent() set search_path = '';
