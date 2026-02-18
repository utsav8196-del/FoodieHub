-- Create storage bucket for food images
INSERT INTO storage.buckets (id, name, public)
VALUES ('food-images', 'food-images', true);

-- RLS policies for food-images bucket
CREATE POLICY "Food images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'food-images');

CREATE POLICY "Admins can upload food images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'food-images' 
  AND has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Admins can update food images"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'food-images' 
  AND has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Admins can delete food images"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'food-images' 
  AND has_role(auth.uid(), 'admin'::app_role)
);