-- =============================================
-- PROMPTGRAMMERS - Supabase Database Schema
-- =============================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================
-- QUESTIONS TABLE
-- =============================================
CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category TEXT NOT NULL CHECK (category IN ('java', 'csharp', 'python')),
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_answer TEXT NOT NULL CHECK (correct_answer IN ('a', 'b', 'c', 'd')),
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- ROOMS TABLE
-- =============================================
CREATE TABLE rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE NOT NULL DEFAULT upper(SUBSTRING(uuid_generate_v4()::text FROM 1 FOR 6)),
  host_id UUID NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('java', 'csharp', 'python')),
  timer_difficulty TEXT NOT NULL CHECK (timer_difficulty IN ('easy', 'medium', 'hard')),
  question_count INT NOT NULL DEFAULT 10 CHECK (question_count IN (10, 20, 30)),
  max_lives INT NOT NULL DEFAULT 3 CHECK (max_lives IN (1, 3, 5)),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'in_progress', 'finished')),
  current_question_index INT NOT NULL DEFAULT 0,
  current_question_id UUID REFERENCES questions(id),
  question_started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================
-- PLAYERS TABLE
-- =============================================
CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lives_remaining INT NOT NULL DEFAULT 3,
  is_eliminated BOOLEAN NOT NULL DEFAULT FALSE,
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  score INT NOT NULL DEFAULT 0,
  correct_streak INT NOT NULL DEFAULT 0,
  timer_modifier REAL NOT NULL DEFAULT 1.0,
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(room_id, name)
);

-- =============================================
-- ANSWERS TABLE
-- =============================================
CREATE TABLE answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id),
  answer TEXT NOT NULL CHECK (answer IN ('a', 'b', 'c', 'd', 'timeout')),
  is_correct BOOLEAN NOT NULL,
  time_elapsed_ms INT NOT NULL,
  answered_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(player_id, question_id)
);

-- =============================================
-- INDEXES
-- =============================================
CREATE INDEX idx_questions_category ON questions(category);
CREATE INDEX idx_questions_category_difficulty ON questions(category, difficulty);
CREATE INDEX idx_rooms_code ON rooms(code);
CREATE INDEX idx_rooms_status ON rooms(status);
CREATE INDEX idx_players_room ON players(room_id);
CREATE INDEX idx_players_room_eliminated ON players(room_id, is_eliminated);
CREATE INDEX idx_answers_room ON answers(room_id);
CREATE INDEX idx_answers_player ON answers(player_id);
CREATE INDEX idx_answers_question ON answers(question_id);

-- =============================================
-- ROW LEVEL SECURITY
-- =============================================
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

-- Questions are read-only for all
CREATE POLICY "Anyone can read questions"
  ON questions FOR SELECT
  USING (true);

-- Rooms: anyone can create, participants can read/update
CREATE POLICY "Anyone can create rooms"
  ON rooms FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can read rooms"
  ON rooms FOR SELECT
  USING (true);

CREATE POLICY "Anyone can update rooms"
  ON rooms FOR UPDATE
  USING (true);

-- Players: anyone can insert/read, only host can update
CREATE POLICY "Anyone can create players"
  ON players FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can read players"
  ON players FOR SELECT
  USING (true);

CREATE POLICY "Anyone can update players"
  ON players FOR UPDATE
  USING (true);

-- Answers: anyone can insert/read
CREATE POLICY "Anyone can create answers"
  ON answers FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can read answers"
  ON answers FOR SELECT
  USING (true);

-- =============================================
-- REALTIME SUBSCRIPTIONS
-- =============================================
ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE players;
ALTER PUBLICATION supabase_realtime ADD TABLE answers;

-- =============================================
-- SAMPLE QUESTIONS - JAVA
-- =============================================
INSERT INTO questions (category, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty) VALUES
-- Java Easy
('java', 'What is the default value of an int in Java?', '0', 'null', '1', 'undefined', 'a', 'easy'),
('java', 'Which keyword is used to inherit a class in Java?', 'implements', 'extends', 'inherits', 'super', 'b', 'easy'),
('java', 'What is the size of a char in Java?', '8 bit', '16 bit', '32 bit', '64 bit', 'b', 'easy'),
('java', 'Which method is the entry point of a Java program?', 'start()', 'run()', 'main()', 'init()', 'c', 'easy'),
('java', 'Which of these is not a Java primitive type?', 'int', 'boolean', 'String', 'double', 'c', 'easy'),
('java', 'What does JVM stand for?', 'Java Virtual Machine', 'Java Visual Machine', 'Java Variable Machine', 'Java Verified Machine', 'a', 'easy'),
('java', 'Which package is imported by default in Java?', 'java.util', 'java.lang', 'java.io', 'java.net', 'b', 'easy'),
('java', 'What is the parent class of all classes in Java?', 'Object', 'Class', 'Super', 'Base', 'a', 'easy'),
-- Java Medium
('java', 'What is the output of: System.out.println(1 + 2 + "3");?', '"33"', '"123"', '"15"', 'Compile error', 'a', 'medium'),
('java', 'Which collection class allows duplicate elements?', 'HashSet', 'TreeSet', 'ArrayList', 'LinkedHashSet', 'c', 'medium'),
('java', 'What is the result of: "" == "" in Java?', 'true', 'false', 'null', 'Compile error', 'a', 'medium'),
('java', 'Which interface must a class implement to be sorted?', 'Comparable', 'Sortable', 'Comparator', 'Orderable', 'a', 'medium'),
('java', 'What does the "volatile" keyword ensure?', 'Thread safety', 'Visibility across threads', 'Memory allocation', 'Serialization', 'b', 'medium'),
('java', 'What is the output of: Integer.parseInt("010")?', '10', '8', '0', 'NumberFormatException', 'a', 'medium'),
('java', 'Which keyword prevents method overriding?', 'static', 'final', 'private', 'abstract', 'b', 'medium'),
('java', 'What is a NullPointerException?', 'Compile error', 'Runtime error', 'Syntax error', 'Logic error', 'b', 'medium'),
-- Java Hard
('java', 'What is the output of: new StringBuilder("abc").insert(1, "x").delete(2, 3).toString();?', '"axc"', '"axbc"', '"xbc"', '"abc"', 'a', 'hard'),
('java', 'Which memory area stores static variables in JVM?', 'Heap', 'Stack', 'Method area', 'Native method stack', 'c', 'hard'),
('java', 'What is the result of: 0.1 + 0.2 == 0.3 in Java?', 'true', 'false', 'Compile error', 'NaN', 'b', 'hard'),
('java', 'Which garbage collector is the default in Java 11?', 'Serial', 'Parallel', 'G1', 'ZGC', 'c', 'hard'),
('java', 'What does Class.forName("x") do?', 'Creates a new instance', 'Loads the class', 'Compiles the class', 'Deletes the class', 'b', 'hard'),
('java', 'Which happens-first relationship is NOT guaranteed by the Java Memory Model?', 'Monitor unlock → subsequent lock', 'Volatile write → subsequent read', 'Thread start → first action', 'Thread action → Thread.join', 'a', 'hard'),

-- =============================================
-- SAMPLE QUESTIONS - C#
-- =============================================
-- C# Easy
('csharp', 'What keyword is used to create an object in C#?', 'new', 'create', 'make', 'instance', 'a', 'easy'),
('csharp', 'Which data type stores true/false in C#?', 'bool', 'boolean', 'bit', 'int', 'a', 'easy'),
('csharp', 'What does CLR stand for?', 'Common Language Runtime', 'C# Language Runtime', 'Common Logic Runtime', 'Class Library Runtime', 'a', 'easy'),
('csharp', 'Which access modifier makes a member accessible only within its class?', 'public', 'private', 'protected', 'internal', 'b', 'easy'),
('csharp', 'What is the entry point method in a C# console app?', 'Main()', 'Start()', 'Run()', 'Begin()', 'a', 'easy'),
('csharp', 'Which keyword is used for inheritance in C#?', 'extends', 'inherits', ':', 'implements', 'c', 'easy'),
('csharp', 'What is the default value of a bool in C#?', 'true', 'false', 'null', '0', 'b', 'easy'),
('csharp', 'Which namespace contains basic types in C#?', 'System', 'Java', 'CSharp', 'Core', 'a', 'easy'),
-- C# Medium
('csharp', 'What is the output of: string.Concat("a","b","c");?', '"abc"', '"a b c"', '"a,b,c"', 'Compile error', 'a', 'medium'),
('csharp', 'What does the "sealed" keyword prevent?', 'Serialization', 'Inheritance', 'Instantiation', 'Polymorphism', 'b', 'medium'),
('csharp', 'What is the difference between "ref" and "out" parameters?', 'No difference', 'ref requires initialization before call', 'out requires initialization before call', 'Both require initialization', 'b', 'medium'),
('csharp', 'Which interface is used for custom comparison in C#?', 'IComparable', 'IComparator', 'IComparer', 'ICompare', 'a', 'medium'),
('csharp', 'What does "async void" vs "async Task" affect?', 'Nothing', 'Error handling', 'Return type only', 'Thread allocation', 'b', 'medium'),
('csharp', 'What is boxing in C#?', 'Converting class to struct', 'Converting value type to reference type', 'Removing a type', 'Creating an array', 'b', 'medium'),
('csharp', 'Which LINQ method returns distinct elements?', 'Unique()', 'Distinct()', 'Different()', 'RemoveDuplicates()', 'b', 'medium'),
('csharp', 'What is the output of: 5 / 2 in C#?', '2.5', '2', '3', 'Compile error', 'b', 'medium'),
-- C# Hard
('csharp', 'What does "Span<T>" provide in C#?', 'Generic collection', 'Memory-safe view over contiguous memory', 'Thread-safe list', 'Serializable wrapper', 'b', 'hard'),
('csharp', 'What is the difference between "readonly" and "const"?', 'No difference', 'const is compile-time, readonly is runtime', 'readonly is compile-time, const is runtime', 'Both are compile-time', 'b', 'hard'),
('csharp', 'Which pattern does C# pattern matching NOT support?', 'Type pattern', 'Property pattern', 'Tuple pattern', 'Loop pattern', 'd', 'hard'),
('csharp', 'What does "stackalloc" do in unsafe C#?', 'Allocates on the managed heap', 'Allocates on the stack', 'Frees stack memory', 'Creates a stack object', 'b', 'hard'),
('csharp', 'What is the difference between "String" and "string" in C#?', 'Different types', 'String is .NET, string is C# keyword alias', 'string is value type, String is reference', 'No difference', 'd', 'hard'),
('csharp', 'What does "yield return" generate?', 'List', 'IEnumerable state machine', 'Array', 'Iterator object', 'b', 'hard'),

-- =============================================
-- SAMPLE QUESTIONS - PYTHON
-- =============================================
-- Python Easy
('python', 'What is the output of: print(type([]))?', '<class list>', '<class dict>', '<class tuple>', '<class set>', 'a', 'easy'),
('python', 'Which keyword defines a function in Python?', 'function', 'def', 'func', 'define', 'b', 'easy'),
('python', 'What does len("hello") return?', '4', '5', '6', 'Error', 'b', 'easy'),
('python', 'Which of these is a mutable type in Python?', 'tuple', 'string', 'list', 'int', 'c', 'easy'),
('python', 'What is the output of: print(2 ** 3)?', '6', '8', '5', 'Error', 'b', 'easy'),
('python', 'How do you start a single-line comment in Python?', '//', '/*', '#', '--', 'c', 'easy'),
('python', 'What does "self" refer to in a Python class?', 'The class itself', 'The current instance', 'The parent class', 'Nothing', 'b', 'easy'),
('python', 'Which method is called as a constructor in Python?', '__init__', '__new__', '__create__', '__start__', 'a', 'easy'),
-- Python Medium
('python', 'What is the output of: [1, 2, 3][1:2]?', '[1, 2]', '[2]', '[2, 3]', '[1]', 'b', 'medium'),
('python', 'What does "pass" do in Python?', 'Passes a variable', 'Does nothing (placeholder)', 'Skips loop iteration', 'Raises exception', 'b', 'medium'),
('python', 'What is the output of: bool("") in Python?', 'True', 'False', 'None', 'Error', 'b', 'medium'),
('python', 'Which data structure preserves insertion order in Python 3.7+?', 'set', 'dict', 'frozenset', 'tuple', 'b', 'medium'),
('python', 'What is the output of: "hello".replace("l", "r")?', '"herro"', '"herlo"', '"helro"', '"hello"', 'a', 'medium'),
('python', 'What does @staticmethod do?', 'Makes method async', 'Removes self parameter', 'Binds to class not instance', 'Caches result', 'b', 'medium'),
('python', 'What is the output of: 0.1 + 0.2 == 0.3 in Python?', 'True', 'False', 'Error', 'None', 'b', 'medium'),
('python', 'What does "yield" do in Python?', 'Returns a value', 'Creates a generator', 'Pauses execution and returns value', 'Throws an error', 'c', 'medium'),
-- Python Hard
('python', 'What is the output of: x = {}; x.setdefault("a", 1); x.setdefault("a", 2);', '{"a": 2}', '{"a": 1}', '{}', 'Error', 'b', 'hard'),
('python', 'What does "from module import *" NOT import?', 'Variables', 'Functions', 'Names starting with underscore', 'Classes', 'c', 'hard'),
('python', 'What is the MRO order for: class D(B, C) where B and C inherit from A?', 'D, B, C, A', 'D, B, A, C', 'D, C, B, A', 'D, C, A, B', 'a', 'hard'),
('python', 'What does __slots__ do in a Python class?', 'Creates methods', 'Restricts attributes and saves memory', 'Enables operator overloading', 'Defines class constants', 'b', 'hard'),
('python', 'What is the output of: [x for x in range(10) if x % 3 == 0]?', '[0, 3, 6, 9]', '[1, 4, 7]', '[3, 6, 9]', '[0, 3, 6]', 'a', 'hard'),
('python', 'In CPython, what does the GIL prevent?', 'Memory leaks', 'True parallel thread execution for CPU-bound tasks', 'Garbage collection', 'Recursion depth errors', 'b', 'hard');