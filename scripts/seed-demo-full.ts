import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/db";

const DEMO_SCHOOL_ID = "11111111-1111-4111-8111-111111111111";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Missing Supabase env vars in .env.local");

  const admin = createClient<Database>(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const demoStaffRoster = [
    {
      employee_code: "STF-012",
      full_name: "Ramesh Iyer",
      category: "Staff",
      sub_role: "accountant",
      department: "Accounts & Finance",
      designation: "Senior School Accountant",
      qualification: "M.Com, CA Inter",
      experience_years: 9,
      phone: "+91 98230 44554",
      email: "ramesh.iyer@greenwood.edu",
      base_salary_inr: 45000,
      allowances_inr: 9000,
      deductions_inr: 4500,
      status: "Active",
    },
    {
      employee_code: "STF-013",
      full_name: "Vikram Rathore",
      category: "Staff",
      sub_role: "transport",
      department: "Transport & Fleet",
      designation: "Transport Fleet Supervisor",
      qualification: "Diploma in Logistics",
      experience_years: 7,
      phone: "+91 98230 44555",
      email: "vikram.rathore@greenwood.edu",
      base_salary_inr: 32000,
      allowances_inr: 5000,
      deductions_inr: 2800,
      status: "Active",
    },
    {
      employee_code: "STF-014",
      full_name: "Sunita Deshmukh",
      category: "Staff",
      sub_role: "hostel",
      department: "Hostel & Boarding",
      designation: "Girls Hostel Warden",
      qualification: "M.A. Sociology",
      experience_years: 8,
      phone: "+91 98230 44556",
      email: "sunita.deshmukh@greenwood.edu",
      base_salary_inr: 36000,
      allowances_inr: 6000,
      deductions_inr: 3200,
      status: "On Leave",
    },
    {
      employee_code: "STF-015",
      full_name: "Neha Kapoor",
      category: "Staff",
      sub_role: "receptionist",
      department: "Front Office",
      designation: "Front Desk & Admissions Coordinator",
      qualification: "B.B.A.",
      experience_years: 5,
      phone: "+91 98230 44557",
      email: "neha.kapoor@greenwood.edu",
      base_salary_inr: 28000,
      allowances_inr: 4000,
      deductions_inr: 2200,
      status: "Active",
    },
    {
      employee_code: "STF-016",
      full_name: "Deepak Verma",
      category: "Staff",
      sub_role: null,
      department: "Science Labs",
      designation: "Senior Lab Assistant",
      qualification: "B.Sc. Chemistry",
      experience_years: 6,
      phone: "+91 98230 44558",
      email: "deepak.verma@greenwood.edu",
      base_salary_inr: 26000,
      allowances_inr: 4000,
      deductions_inr: 2000,
      status: "Active",
    },
    {
      employee_code: "STF-017",
      full_name: "Rajendra Tiwari",
      category: "Staff",
      sub_role: null,
      department: "Campus Security",
      designation: "Chief Security Supervisor",
      qualification: "Ex-Serviceman Cert.",
      experience_years: 11,
      phone: "+91 98230 44559",
      email: "rajendra.tiwari@greenwood.edu",
      base_salary_inr: 24000,
      allowances_inr: 3500,
      deductions_inr: 1800,
      status: "Active",
    },
  ];

  const { data: existingStaffRows } = await admin
    .from("staff_members")
    .select("employee_code")
    .eq("school_id", DEMO_SCHOOL_ID)
    .is("deleted_at", null);
  const existingStaffCodes = new Set((existingStaffRows ?? []).map((s) => s.employee_code));
  const missingStaff = demoStaffRoster.filter((s) => !existingStaffCodes.has(s.employee_code));
  if (missingStaff.length > 0) {
    await admin.from("staff_members").insert(
      missingStaff.map((s) => ({ school_id: DEMO_SCHOOL_ID, ...s })),
    );
  }

  const [
    studentsRes,
    staffRes,
    classesRes,
    subjectsRes,
    ayRes,
    examsRes,
    booksRes,
    routesRes,
    roomsRes,
    homeworkRes,
    slotsRes,
    profilesRes,
    receiptsRes,
  ] = await Promise.all([
    admin.from("students").select("id, full_name, admission_no, class_id, section_name").eq("school_id", DEMO_SCHOOL_ID).is("deleted_at", null),
    admin.from("staff_members").select("id, full_name, category, base_salary_inr").eq("school_id", DEMO_SCHOOL_ID).is("deleted_at", null),
    admin.from("school_classes").select("id, name").eq("school_id", DEMO_SCHOOL_ID).is("deleted_at", null),
    admin.from("subjects").select("id, name, code").eq("school_id", DEMO_SCHOOL_ID).is("deleted_at", null),
    admin.from("academic_years").select("id, name").eq("school_id", DEMO_SCHOOL_ID).eq("status", "Active").limit(1).maybeSingle(),
    admin.from("exams").select("id, name, status").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("library_books").select("id, title, accession_no").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("transport_routes").select("id, name").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("hostel_rooms").select("id, room_no, hostel_block").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("homework_assignments").select("id, title").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("timetable_slots").select("id, teacher_id").eq("school_id", DEMO_SCHOOL_ID),
    admin.from("profiles").select("id, role, full_name").eq("school_id", DEMO_SCHOOL_ID).is("deleted_at", null),
    admin.from("fee_receipts").select("id, receipt_number, student_id").eq("school_id", DEMO_SCHOOL_ID),
  ]);

  const students = studentsRes.data ?? [];
  const staff = staffRes.data ?? [];
  const classes = classesRes.data ?? [];
  const subjects = subjectsRes.data ?? [];
  const ayId = ayRes.data?.id ?? null;
  const exams = examsRes.data ?? [];
  if (!exams.some((e) => e.status !== "Published")) {
    await admin.from("exams").insert({
      school_id: DEMO_SCHOOL_ID,
      academic_year_id: ayId,
      name: "Unit Test 2 — Dec 2026",
      term_name: "Unit Evaluation",
      weightage_pct: 50,
      start_date: "2026-12-18",
      end_date: "2026-12-23",
      status: "Scheduled",
    });
  }
  const books = booksRes.data ?? [];
  const routes = routesRes.data ?? [];
  const rooms = roomsRes.data ?? [];
  const homeworks = homeworkRes.data ?? [];
  const teachers = staff.filter((s) => s.category === "Teacher");
  const slots = slotsRes.data ?? [];
  if (slots.length === 0 && classes.length > 0 && subjects.length > 0 && teachers.length > 0) {
    const weekdays: Array<"Mon" | "Tue" | "Wed" | "Thu" | "Fri"> = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    await admin.from("timetable_slots").upsert(
      weekdays.map((day, idx) => ({
        school_id: DEMO_SCHOOL_ID,
        class_id: classes[0].id,
        section_name: "A",
        day_of_week: day,
        period_number: (idx % 3) + 1,
        start_time: ["08:30", "09:20", "10:25"][idx % 3],
        end_time: ["09:15", "10:05", "11:10"][idx % 3],
        subject_id: subjects[idx % subjects.length].id,
        teacher_id: teachers[idx % teachers.length].id,
        room_no: `Room ${201 + idx}`,
      })),
      { onConflict: "school_id,class_id,section_name,day_of_week,period_number" },
    );
  }
  const profiles = profilesRes.data ?? [];
  const receipts = receiptsRes.data ?? [];

  const adminProf = profiles.find((p) => p.role === "admin") ?? profiles[0];
  const teacherProf = profiles.find((p) => p.role === "teacher") ?? profiles[0];
  const parentProf = profiles.find((p) => p.role === "parent") ?? profiles[0];
  const studentProf = profiles.find((p) => p.role === "student") ?? profiles[0];

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  // 1. Student Attendance (today + yesterday for all 5 students)
  if (students.length > 0 && classes.length > 0) {
    const attRows = [today, yesterday].flatMap((d) =>
      students.map((stu, idx) => ({
        school_id: DEMO_SCHOOL_ID,
        academic_year_id: ayId,
        class_id: stu.class_id ?? classes[0].id,
        section_name: stu.section_name || "A",
        attendance_date: d,
        student_id: stu.id,
        status: idx === 2 && d === yesterday ? "Absent" : idx === 4 && d === today ? "Late" : "Present",
        remarks: idx === 4 && d === today ? "Traffic delay" : "",
      })),
    );
    await admin.from("student_attendance").upsert(attRows, { onConflict: "school_id,student_id,attendance_date" });
  }

  // 2. Staff Attendance & Payroll Slips & Staff Leave Requests
  if (staff.length > 0) {
    await admin.from("staff_attendance").upsert(
      staff.map((st, idx) => ({
        school_id: DEMO_SCHOOL_ID,
        attendance_date: today,
        staff_id: st.id,
        status: idx === 2 ? "Late" : "Present",
        check_in_time: idx === 2 ? "08:42 AM" : "08:05 AM",
      })),
      { onConflict: "school_id,staff_id,attendance_date" },
    );

    await admin.from("payroll_slips").upsert(
      staff.map((st, idx) => {
        const gross = Number(st.base_salary_inr || 55000);
        const ded = Math.round(gross * 0.1);
        return {
          school_id: DEMO_SCHOOL_ID,
          staff_id: st.id,
          month_label: "November 2026",
          gross_inr: gross,
          deductions_inr: ded,
          net_inr: gross - ded,
          status: idx === 0 ? "Paid" : "Processed",
          paid_at: idx === 0 ? new Date().toISOString() : null,
        };
      }),
      { onConflict: "school_id,staff_id,month_label" },
    );

    const { count: leaveCount } = await admin
      .from("staff_leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((leaveCount ?? 0) === 0) {
      await admin.from("staff_leave_requests").insert([
        {
          school_id: DEMO_SCHOOL_ID,
          staff_id: staff[0].id,
          leave_type: "Casual Leave",
          from_date: "2026-12-08",
          to_date: "2026-12-09",
          days_count: 2,
          reason: "Family wedding outstation",
          status: "Pending",
        },
        {
          school_id: DEMO_SCHOOL_ID,
          staff_id: staff[Math.min(1, staff.length - 1)].id,
          leave_type: "Medical Leave",
          from_date: "2026-11-18",
          to_date: "2026-11-18",
          days_count: 1,
          reason: "Dental appointment",
          status: "Approved",
        },
      ]);
    }
  }

  // 3. Exam Schedules (ensure every exam has schedules)
  if (exams.length > 0 && classes.length > 0 && subjects.length > 0) {
    const { count: schedCount } = await admin
      .from("exam_schedules")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((schedCount ?? 0) === 0) {
      await admin.from("exam_schedules").insert(
        subjects.slice(0, 4).map((sub, idx) => ({
          school_id: DEMO_SCHOOL_ID,
          exam_id: exams[0].id,
          class_id: classes[0].id,
          subject_id: sub.id,
          exam_date: `2026-12-${String(10 + idx * 2).padStart(2, "0")}`,
          start_time: "09:30 AM",
          max_marks: 100,
          room_no: `Exam Hall ${idx + 1}`,
        })),
      );
    }
  }

  // 4. Fee Concessions & Fee Refunds
  if (students.length > 0) {
    const { count: concCount } = await admin
      .from("fee_concessions")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((concCount ?? 0) === 0) {
      await admin.from("fee_concessions").insert([
        {
          school_id: DEMO_SCHOOL_ID,
          student_id: students[0].id,
          title: "Academic Merit Scholarship (10%)",
          concession_type: "percent",
          concession_value: 10,
          status: "Active",
        },
        {
          school_id: DEMO_SCHOOL_ID,
          student_id: students[Math.min(1, students.length - 1)].id,
          title: "Sibling Fee Concession",
          concession_type: "amount",
          concession_value: 3500,
          status: "Active",
        },
      ]);
    }
  }

  if (receipts.length > 0 && students.length > 0) {
    const { count: refCount } = await admin
      .from("fee_refunds")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((refCount ?? 0) === 0) {
      await admin.from("fee_refunds").insert({
        school_id: DEMO_SCHOOL_ID,
        receipt_id: receipts[0].id,
        student_id: receipts[0].student_id,
        amount_inr: 500,
        reason: "Lab security deposit adjustment",
      });
    }
  }

  // 5. Timetable Substitutions
  if (slots.length > 0 && teachers.length > 0) {
    const { count: subCount } = await admin
      .from("timetable_substitutions")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((subCount ?? 0) === 0) {
      await admin.from("timetable_substitutions").insert({
        school_id: DEMO_SCHOOL_ID,
        slot_id: slots[0].id,
        sub_date: today,
        original_teacher_id: slots[0].teacher_id ?? teachers[0].id,
        substitute_teacher_id: teachers[Math.min(1, teachers.length - 1)].id,
        reason: "CBSE Board Moderation Duty",
      });
    }
  }

  // 6. Communication: Holidays, Complaints, Messages, Notifications, Communication Logs
  const { count: holCount } = await admin
    .from("school_holidays")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((holCount ?? 0) === 0) {
    await admin.from("school_holidays").insert([
      { school_id: DEMO_SCHOOL_ID, title: "Christmas Break Begins", holiday_date: "2026-12-25", category: "Gazetted" },
      { school_id: DEMO_SCHOOL_ID, title: "Republic Day Celebration", holiday_date: "2027-01-26", category: "Gazetted" },
      { school_id: DEMO_SCHOOL_ID, title: "Annual Science & Robotics Expo", holiday_date: "2026-12-12", category: "Event" },
      { school_id: DEMO_SCHOOL_ID, title: "Pre-Board Practicals Window", holiday_date: "2027-01-15", category: "Exam" },
    ]);
  }

  const { count: cmpCount } = await admin
    .from("complaints")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((cmpCount ?? 0) === 0) {
    await admin.from("complaints").insert([
      {
        school_id: DEMO_SCHOOL_ID,
        submitted_by: parentProf?.id ?? null,
        submitter_name: "Mr. Rajesh Sharma",
        category: "Transport",
        subject: "Bus Route #04 morning pickup timing",
        description: "Requesting confirmation of 07:35 AM winter pickup stop timing at Oakridge.",
        status: "In Review",
        resolution_note: "Transport desk verifying winter timetable with driver.",
      },
      {
        school_id: DEMO_SCHOOL_ID,
        submitted_by: studentProf?.id ?? null,
        submitter_name: "Aarav Sharma",
        category: "Academics",
        subject: "Physics lab apparatus locker key",
        description: "Locker #12 key replacement requested for senior secondary lab.",
        status: "Resolved",
        resolution_note: "Duplicate key issued by Lab Assistant.",
      },
    ]);
  }

  const { count: msgCount } = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((msgCount ?? 0) === 0) {
    await admin.from("messages").insert([
      {
        school_id: DEMO_SCHOOL_ID,
        sender_id: teacherProf?.id ?? null,
        sender_name: "Mrs. Kavita Nair (Class Teacher 10-A)",
        recipient_id: parentProf?.id ?? null,
        recipient_name: "Mr. Rajesh Sharma",
        subject: "Mid-Term Revision Schedule",
        body: "Dear Parent, please ensure Aarav completes the Trigonometry revision sheet before Friday PTM.",
        is_read: false,
      },
      {
        school_id: DEMO_SCHOOL_ID,
        sender_id: adminProf?.id ?? null,
        sender_name: "Principal Office",
        recipient_id: teacherProf?.id ?? null,
        recipient_name: "All Teaching Faculty",
        subject: "Question Paper Moderation Deadline",
        body: "All Term-1 final question paper sets must be uploaded to Exam Cell by 4:00 PM Thursday.",
        is_read: true,
      },
    ]);
  }

  const { count: notifCount } = await admin
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((notifCount ?? 0) === 0 && profiles.length > 0) {
    await admin.from("notifications").insert([
      {
        school_id: DEMO_SCHOOL_ID,
        user_id: adminProf?.id ?? profiles[0].id,
        title: "Term 1 Report Cards Ready for Review",
        body: "Class 10-A marks verification is complete and ready for publication.",
        category: "Academic",
        href: "/admin/exams/results",
        is_read: false,
      },
      {
        school_id: DEMO_SCHOOL_ID,
        user_id: parentProf?.id ?? profiles[0].id,
        title: "Term 3 Tuition Reminder",
        body: "Upcoming installment schedule is active in your Parent Fees portal.",
        category: "Fees",
        href: "/parent/fees",
        is_read: false,
      },
      {
        school_id: DEMO_SCHOOL_ID,
        user_id: studentProf?.id ?? profiles[0].id,
        title: "New Study Material Uploaded",
        body: "Quadratic Equations Revision Guide has been shared by Mathematics Dept.",
        category: "Academic",
        href: "/student/study-material",
        is_read: false,
      },
    ]);
  }

  const { count: commLogCount } = await admin
    .from("communication_logs")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((commLogCount ?? 0) === 0) {
    await admin.from("communication_logs").insert([
      {
        school_id: DEMO_SCHOOL_ID,
        channel: "Email",
        recipient: "rajesh.sharma@gmail.com",
        subject: "Fee Receipt Issued — Greenwood International Academy",
        status: "Sent",
        provider_ref: "SMTP-DEMO-001",
      },
      {
        school_id: DEMO_SCHOOL_ID,
        channel: "SMS",
        recipient: "+91 98250 11223",
        subject: "Attendance Check-In Confirmed (08:18 AM)",
        status: "Queued",
        provider_ref: "SMS-ADAPTER-READY",
      },
    ]);
  }

  // 7. LMS: Extra Homework, Submissions, Study Materials (with real bucket file!), Student Leave, Remarks
  if (homeworks.length > 0 && students.length > 0) {
    await admin.from("homework_submissions").upsert(
      {
        school_id: DEMO_SCHOOL_ID,
        assignment_id: homeworks[0].id,
        student_id: students[0].id,
        submission_text: "Completed exercises 1-15 with step-by-step graphs.",
        status: "Graded",
        score: 19,
        feedback: "Excellent step clarity!",
        graded_at: new Date().toISOString(),
      },
      { onConflict: "school_id,assignment_id,student_id" },
    );
  }

  const { count: matCount } = await admin
    .from("study_materials")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((matCount ?? 0) === 0 && classes.length > 0) {
    const samplePdfPath = `${DEMO_SCHOOL_ID}/demo-study-guide.txt`;
    await admin.storage
      .from("study-material")
      .upload(
        samplePdfPath,
        Buffer.from("EduCore Demo Study Material: Chapter 5 Arithmetic Progressions & Practice Set."),
        { contentType: "text/plain", upsert: true },
      );
    await admin.from("study_materials").insert([
      {
        school_id: DEMO_SCHOOL_ID,
        class_id: classes[0].id,
        subject_id: subjects[0]?.id ?? null,
        title: "Ch. 5 Arithmetic Progressions — Revision Notes",
        material_type: "PDF / Notes",
        storage_path: samplePdfPath,
        uploaded_by: teacherProf?.id ?? null,
      },
      {
        school_id: DEMO_SCHOOL_ID,
        class_id: classes[0].id,
        subject_id: subjects[Math.min(1, subjects.length - 1)]?.id ?? null,
        title: "Term 1 Sample Question Paper & Solutions",
        material_type: "Practice Paper",
        storage_path: samplePdfPath,
        uploaded_by: teacherProf?.id ?? null,
      },
    ]);
  }

  if (students.length > 0) {
    const { count: sLeaveCount } = await admin
      .from("student_leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((sLeaveCount ?? 0) === 0) {
      await admin.from("student_leave_requests").insert([
        {
          school_id: DEMO_SCHOOL_ID,
          student_id: students[0].id,
          requested_by: parentProf?.id ?? null,
          from_date: "2026-11-19",
          to_date: "2026-11-19",
          reason: "Family religious ceremony",
          status: "Approved",
        },
        {
          school_id: DEMO_SCHOOL_ID,
          student_id: students[Math.min(1, students.length - 1)].id,
          requested_by: parentProf?.id ?? null,
          from_date: "2026-12-04",
          to_date: "2026-12-05",
          reason: "Outstation inter-school Olympiad travel",
          status: "Pending",
        },
      ]);
    }

    const { count: remCount } = await admin
      .from("student_remarks")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((remCount ?? 0) === 0) {
      await admin.from("student_remarks").insert([
        {
          school_id: DEMO_SCHOOL_ID,
          student_id: students[0].id,
          author_name: "Mrs. Kavita Nair",
          category: "Achievement",
          note: "First rank in Inter-House Mathematics Quiz.",
        },
      ]);
    }
  }

  // 8. Library Issues, Transport Assignments, Hostel Allocations, Issued Certificates, Support Tickets
  if (books.length > 0 && students.length > 0) {
    const { count: issueCount } = await admin
      .from("library_issues")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((issueCount ?? 0) === 0) {
      await admin.from("library_issues").insert([
        {
          school_id: DEMO_SCHOOL_ID,
          book_id: books[0].id,
          member_type: "Student",
          member_id: students[0].id,
          member_name: students[0].full_name,
          issued_on: yesterday,
          due_on: "2026-12-14",
          fine_inr: 0,
          status: "Issued",
        },
        {
          school_id: DEMO_SCHOOL_ID,
          book_id: books[Math.min(1, books.length - 1)].id,
          member_type: "Student",
          member_id: students[Math.min(1, students.length - 1)].id,
          member_name: students[Math.min(1, students.length - 1)].full_name,
          issued_on: "2026-11-01",
          due_on: "2026-11-15",
          fine_inr: 30,
          status: "Overdue",
        },
      ]);
    }
  }

  if (routes.length > 0 && students.length > 0) {
    await admin.from("transport_assignments").upsert(
      students.slice(0, 3).map((stu, idx) => ({
        school_id: DEMO_SCHOOL_ID,
        route_id: routes[0].id,
        student_id: stu.id,
        pickup_stop: idx === 0 ? "Oakridge Gate" : idx === 1 ? "Baner Square" : "University Chowk",
        status: "Active",
      })),
      { onConflict: "school_id,student_id" },
    );
  }

  if (rooms.length > 0 && students.length > 0) {
    const { count: hallocCount } = await admin
      .from("hostel_allocations")
      .select("id", { count: "exact", head: true })
      .eq("school_id", DEMO_SCHOOL_ID);
    if ((hallocCount ?? 0) === 0) {
      await admin.from("hostel_allocations").insert({
        school_id: DEMO_SCHOOL_ID,
        room_id: rooms[0].id,
        student_id: students[Math.min(2, students.length - 1)].id,
        bed_label: "Bed A-1",
        allocated_on: "2026-06-15",
        status: "Allocated",
      });
    }
  }

  if (students.length > 0) {
    const { data: certToken } = await admin
      .from("qr_verification_tokens")
      .insert({
        school_id: DEMO_SCHOOL_ID,
        doc_type: "certificate",
        student_id: students[0].id,
        reference_code: "CERT-GIA01-2026-001",
        summary: {
          studentName: students[0].full_name,
          admissionNo: students[0].admission_no,
          certificateType: "Bonafide Certificate",
        },
      })
      .select("token")
      .maybeSingle();

    await admin.from("issued_certificates").upsert(
      {
        school_id: DEMO_SCHOOL_ID,
        certificate_no: "CERT-GIA01-2026-001",
        doc_type: "Bonafide Certificate",
        student_id: students[0].id,
        verification_token: certToken?.token ?? null,
        issued_on: today,
        remarks: "Issued for Passport / Scholarship Verification",
      },
      { onConflict: "school_id,certificate_no" },
    );
  }

  const { count: ticketCount } = await admin
    .from("support_tickets")
    .select("id", { count: "exact", head: true })
    .eq("school_id", DEMO_SCHOOL_ID);
  if ((ticketCount ?? 0) === 0) {
    await admin.from("support_tickets").insert({
      school_id: DEMO_SCHOOL_ID,
      created_by: adminProf?.id ?? null,
      subject: "Custom CBSE Marksheet Header Crest Setup",
      category: "Academic Setup",
      priority: "medium",
      description: "Confirming high-resolution crest alignment for Term 1 PDF report cards.",
      status: "in_progress",
    });
  }

  console.log("Demo School (GIA01) full-module seed completed successfully!");
}

main().catch((err) => {
  console.error("seed:demo-full failed:", err);
  process.exit(1);
});

