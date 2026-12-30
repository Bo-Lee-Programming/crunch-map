/* Demo semester (Fall 2026), written for Crunch Map. Three different paste formats on purpose. */
(function (root) {
  root.CRUNCH_DEMO = {
    termStart: "2026-08-24",
    termEnd: "2026-12-18",
    target: 16,
    body: { sleep: 8, wake: "7:30", personal: 2.5, rest: 6 },
    jobs: [{ title: "Library job", shifts: "Tu Th 5-9pm; Sat 10am-12pm", wage: 17.5, payday: "biweekly" }],
    activities: [{ title: "Robotics club", when: "W 7-9pm" }],
    meets: ["MWF 10:00-10:50", "TR 11:00-12:15", "MW 2:00-3:15"],
    bills: [{ title: "Rent", amount: 650, day: 1 }, { title: "Phone", amount: 35, day: 15 }],
    balance: 250,
    busy: [{ title: "Trip home", date: "2026-11-25", hours: 4 }],
    life: [
      { title: "Scholarship application", type: "application", date: "2026-10-09", hours: 8 },
      { title: "Course registration opens", type: "admin", date: "2026-11-09" },
      { title: "Financial aid form (FAFSA)", type: "admin", date: "2026-12-15", hours: 3 }
    ],
    courses: [
      { name: "CS 201 Data Structures", text:
"Week\tDate\tTopic\tDue\n" +
"1\tMon 8/24\tIntro, Big-O\t\n" +
"2\tMon 8/31\tArrays and lists\tHW 1 due 9/4\n" +
"4\tMon 9/14\tStacks and queues\tHW 2 due 9/18\n" +
"6\tMon 9/28\tTrees\tHW 3 due 10/2\n" +
"7\tWed 10/7\tMidterm 1 (in class)\t\n" +
"9\tMon 10/19\tHeaps\tHW 4 due 10/23\n" +
"11\tMon 11/2\tGraphs\tHW 5 due 11/6\n" +
"12\tWed 11/11\tMidterm 2 (in class)\t\n" +
"14\tMon 11/30\tHashing\tFinal project due 12/4\n" +
"16\tFri 12/11\tFinal exam 8-11am\t" },
      { name: "ECON 110 Microeconomics", text:
"Sept 9 - Problem Set 1 due\n" +
"Sept 23 - Problem Set 2 due\n" +
"October 7 - Midterm exam\n" +
"Oct. 21 - Problem Set 3 due\n" +
"November 11: Policy brief (paper) due\n" +
"Nov 18 - Problem Set 4 due\n" +
"December 9 - Final exam, 2pm" },
      { name: "WRIT 150 Writing Seminar", text:
"Essay 1 draft — due Fri, Sep 11\n" +
"Essay 1 final — due Fri, Sep 25\n" +
"Peer review workshop: Oct 16\n" +
"Essay 2 (research paper) due Nov 13\n" +
"Group presentation: Dec 2\n" +
"Portfolio project due December 10" }
    ]
  };
})(typeof window !== "undefined" ? window : globalThis);
