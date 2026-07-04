-- Add HOD (Head of Department) to faculty designations enum
ALTER TYPE app.faculty_designation ADD VALUE IF NOT EXISTS 'hod';
