-- stamp_form_document() is a trigger function only; it must not be callable
-- through the Data API. Match the existing stamp_log / stamp_production_day ACLs.
revoke execute on function public.stamp_form_document() from public, anon, authenticated;
