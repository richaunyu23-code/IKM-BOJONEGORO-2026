-- Apply the 1 MiB per-object limit to the existing private photo bucket.
do $$
begin
  update storage.buckets
  set file_size_limit = 1048576
  where id = 'ikm-documentation';

  if not found then
    raise exception 'Storage bucket ikm-documentation does not exist; run schema.sql first.';
  end if;
end
$$;
