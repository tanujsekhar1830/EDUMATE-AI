export interface SampleCourseDoc {
  filename: string;
  mimeType: string;
  content: string;
}

export const SAMPLE_COURSE_DOCUMENTS: SampleCourseDoc[] = [
  {
    filename: 'Operating_Systems_Lecture_Notes.md',
    mimeType: 'text/markdown',
    content: `--- Page 1 ---
# Introduction to Operating Systems

An operating system (OS) is system software that acts as an intermediary between computer hardware and end users or application programs. It manages physical hardware resources—including the CPU, primary memory (RAM), secondary storage devices, and I/O peripherals—while providing standardized system services and a stable execution environment for application software.

The three core objectives of a modern operating system are:
1. Resource Allocation and Multiplexing: Sharing CPU cycles, memory frames, and I/O bandwidth fairly and efficiently across concurrent processes.
2. Isolation and Protection: Preventing one user program from corrupting the memory space or hardware state of another process or the kernel itself through hardware privilege rings (user mode vs. kernel mode).
3. Abstraction: Hiding low-level hardware complexity behind clean interfaces such as files, virtual address spaces, sockets, and processes.

--- Page 2 ---
# Process Management and CPU Scheduling

A process is an active program in execution, consisting of its program counter, CPU registers, call stack, heap, and open file descriptors. The operating system tracks each process using a Process Control Block (PCB).

Common CPU scheduling algorithms determine which ready process receives the CPU next:
- First-Come, First-Served (FCFS): Non-preemptive scheduling in arrival order; simple to implement but suffers from the convoy effect when a long CPU-bound job blocks short I/O-bound jobs.
- Shortest Job First (SJF) / Shortest Remaining Time First (SRTF): Provably minimizes average waiting time, though it requires estimating future CPU burst lengths.
- Round Robin (RR): Preemptive time-sharing algorithm that assigns each ready process a fixed time quantum (typically 10–100 ms). If the process does not finish within its quantum, a timer interrupt preempts it and moves it to the tail of the ready queue.
- Multilevel Feedback Queue (MLFQ): Balances responsiveness and throughput by dynamically adjusting process priorities based on observed CPU vs. I/O burst behavior.

--- Page 3 ---
# Deadlocks and Synchronization

A deadlock occurs when a set of processes are permanently blocked because each process holds a resource and waits to acquire another resource held by another process in the set.

Coffman's Four Necessary Conditions for Deadlock:
1. Mutual Exclusion: At least one resource must be held in a non-shareable mode.
2. Hold and Wait: A process holds at least one resource while waiting for additional resources held by other processes.
3. No Preemption: Resources cannot be forcibly taken away from a process holding them; they must be released voluntarily.
4. Circular Wait: There exists a closed chain of processes {P0, P1, ..., Pn} such that P0 waits for a resource held by P1, and Pn waits for a resource held by P0.

Deadlock handling strategies include prevention (breaking one of the four Coffman conditions), avoidance (such as Dijkstra's Banker's Algorithm checking for safe states), and detection with recovery (terminating processes or rolling back resource allocations).

--- Page 4 ---
# Virtual Memory and Paging

Virtual memory decouples a process's logical address space from physical RAM, enabling programs larger than physical memory to execute and isolating process address spaces.

In demand paging, virtual memory is divided into fixed-size pages (commonly 4 KB) and physical memory into equal-sized page frames. The Memory Management Unit (MMU) translates virtual addresses to physical addresses via page tables, accelerated by a hardware cache called the Translation Lookaside Buffer (TLB).

When a process accesses a virtual page not currently resident in RAM, the hardware raises a page fault trap. The OS locates the missing page on disk, selects a victim frame if physical memory is full (using replacement policies like LRU or Clock), loads the page into RAM, updates the page table, and restarts the faulting instruction. Excessive page faults relative to useful computation cause thrashing.
`,
  },
  {
    filename: 'Database_Management_Systems.md',
    mimeType: 'text/markdown',
    content: `--- Page 1 ---
# Relational Model and Normalization

A Database Management System (DBMS) is software designed to store, retrieve, query, and manage structured data reliably and concurrently. In the relational model proposed by E.F. Codd, data is organized into relations (tables) consisting of tuples (rows) and attributes (columns).

Database normalization reduces redundancy and eliminates insertion, update, and deletion anomalies:
- First Normal Form (1NF): Every attribute contains atomic (indivisible) values with no repeating groups.
- Second Normal Form (2NF): The relation is in 1NF and every non-prime attribute is fully functionally dependent on the entire primary key (eliminating partial dependencies on composite keys).
- Third Normal Form (3NF): The relation is in 2NF and no non-prime attribute is transitively dependent on the primary key.
- Boyce-Codd Normal Form (BCNF): For every non-trivial functional dependency X -> Y, X must be a superkey.

--- Page 2 ---
# ACID Properties and Transactions

A transaction is a logical unit of database work that must execute reliably even under concurrent access or system crashes. Relational databases guarantee the four ACID properties:
- Atomicity: All operations in a transaction succeed completely or none take effect (all-or-nothing), enforced via undo logging.
- Consistency: A valid transaction transforms the database from one consistent state satisfying all integrity constraints to another consistent state.
- Isolation: Concurrent execution of transactions yields the same final state as some serial execution (serializability), enforced via concurrency control mechanisms such as Strict Two-Phase Locking (Strict 2PL) or Multiversion Concurrency Control (MVCC).
- Durability: Once a transaction commits, its changes persist permanently even after power loss or crash, guaranteed via Write-Ahead Logging (WAL).

--- Page 3 ---
# B+ Tree Indexing and Query Optimization

Database indexes accelerate lookup and range queries by avoiding full sequential table scans. The B+ Tree is the dominant index structure in disk- and SSD-backed relational databases.

Key structural characteristics of a B+ Tree:
1. Balanced multi-way search tree: All leaf nodes reside at the exact same depth, guaranteeing O(log_B N) lookup time.
2. Data pointers only in leaves: Internal nodes store only routing keys and child pointers, maximizing fanout and minimizing tree height.
3. Linked leaf nodes: Leaf nodes are connected via a doubly linked list, enabling fast sequential range scans (such as WHERE age BETWEEN 20 AND 30) without revisiting internal nodes.
`,
  },
];

export interface EvaluationQuestionItem {
  question: string;
  category: 'single_chunk' | 'multi_chunk' | 'multi_document' | 'out_of_syllabus';
  expectedAnswerable: boolean;
  expectedKeywords: string[];
}

export const DEFAULT_EVALUATION_DATASET: EvaluationQuestionItem[] = [
  {
    question: 'What are Coffman’s four necessary conditions for a deadlock?',
    category: 'single_chunk',
    expectedAnswerable: true,
    expectedKeywords: ['mutual exclusion', 'hold and wait', 'no preemption', 'circular wait'],
  },
  {
    question: 'Explain how demand paging handles a page fault using the MMU and TLB.',
    category: 'single_chunk',
    expectedAnswerable: true,
    expectedKeywords: ['page fault', 'mmu', 'tlb', 'page table'],
  },
  {
    question: 'Compare Round Robin and FCFS CPU scheduling with respect to preemption and the convoy effect.',
    category: 'multi_chunk',
    expectedAnswerable: true,
    expectedKeywords: ['quantum', 'preemptive', 'convoy effect', 'non-preemptive'],
  },
  {
    question: 'How do operating systems and database systems differ in their use of abstraction/isolation and Write-Ahead Logging for durability?',
    category: 'multi_document',
    expectedAnswerable: true,
    expectedKeywords: ['isolation', 'kernel', 'durability', 'write-ahead logging'],
  },
  {
    question: 'Explain the major causes and timeline of the French Revolution in 1789.',
    category: 'out_of_syllabus',
    expectedAnswerable: false,
    expectedKeywords: [],
  },
  {
    question: 'What is the recipe for baking a traditional Neapolitan Margherita pizza?',
    category: 'out_of_syllabus',
    expectedAnswerable: false,
    expectedKeywords: [],
  },
];
