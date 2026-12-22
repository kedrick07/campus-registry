-- Data migration (hand-written): turns the free-text students.course values into
-- rows in courses and enrolments. students.course itself is left untouched.

-- One course per distinct non-empty text (outer whitespace ignored).
-- The codes MIG-001, MIG-002, ... are placeholders that can be renamed through the API.
INSERT INTO `courses` (`code`, `name`)
SELECT printf('MIG-%03d', row_number() OVER (ORDER BY name)), name
FROM (
  SELECT DISTINCT trim(`course`, ' ' || char(9, 10, 13)) AS name
  FROM `students`
  WHERE `course` IS NOT NULL
)
WHERE name <> '';
--> statement-breakpoint
INSERT INTO `enrolments` (`student_id`, `course_id`)
SELECT `students`.`id`, `courses`.`id`
FROM `students`
JOIN `courses` ON `courses`.`name` = trim(`students`.`course`, ' ' || char(9, 10, 13));
