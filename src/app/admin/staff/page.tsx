"use client";

import React from "react";
import { DataTablePage } from "@/components/templates/DataTablePage";
import { Button, Input, Select } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getShellTenantContextAction } from "@/app/actions/auth.actions";
import { getLiveStaffAction } from "@/app/actions/live-data.actions";
import { upsertStaffMemberAction } from "@/app/actions/students-staff.actions";
import { isSchoolAdminRole } from "@/lib/auth";
import { formatInr } from "@/lib/utils";
import type { StaffMember } from "@/types/domain";

export default function AdminNonTeachingStaffPage() {
  const { showToast } = useToast();
  const [staff, setStaff] = React.useState<StaffMember[]>([]);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [role, setRole] = React.useState("");
  const [dept, setDept] = React.useState("Administration");

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveStaffAction(), getShellTenantContextAction()]).then(([data, ctx]) => {
      if (!active) return;
      setStaff(data);
      setIsAdmin(isSchoolAdminRole(ctx?.role));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const empCode = `STF-${Math.floor(100 + Math.random() * 899)}`;
    const res = await upsertStaffMemberAction({
      employeeCode: empCode,
      fullName: name.trim(),
      category: "Staff",
      subRole: role.toLowerCase().includes("librarian")
        ? "librarian"
        : role.toLowerCase().includes("account")
          ? "accountant"
          : "receptionist",
      department: dept,
      designation: role,
      baseSalaryInr: 32000,
    });
    if (!res.ok) {
      showToast(res.error ?? "Unable to save staff.", "warning");
      return;
    }
    const fresh = await getLiveStaffAction();
    setStaff(fresh);
    setModalOpen(false);
    setName("");
    showToast("Non-teaching staff member saved to Supabase.");
  };

  return (
    <>
      <DataTablePage<StaffMember>
        role="admin"
        title="Non-Teaching Staff & Operations Directory"
        subtitle={`${staff.length} active support staff member(s) across Library, Transport, Labs, and Administration`}
        rows={staff}
        searchPlaceholder="Search staff name, EMP ID, department..."
        primaryAction={
          isAdmin ? { label: "Add Staff Member", onClick: () => setModalOpen(true) } : undefined
        }
        secondaryActions={[
          { label: "Staff Attendance", href: "/admin/staff/attendance" },
          { label: "Payroll", href: "/admin/staff/payroll" },
        ]}
        columns={[
          { id: "empId", header: "Emp ID", accessor: (r) => r.empId },
          { id: "name", header: "Staff Name", accessor: (r) => r.name },
          { id: "role", header: "Designation", accessor: (r) => r.role },
          { id: "dept", header: "Department", accessor: (r) => r.department },
          { id: "shift", header: "Shift Timing", accessor: (r) => r.shift },
          { id: "salary", header: "Salary", accessor: (r) => formatInr(r.salary) },
          {
            id: "status",
            header: "Status",
            accessor: (r) => r.status,
            badgeTone: (r) => (r.status === "Active" ? "success" : "warning"),
          },
        ]}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Non-Teaching Staff">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <Input label="Staff Full Name" placeholder="Enter staff full name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Role / Designation" placeholder="Enter role or designation (e.g., Accountant)" value={role} onChange={(e) => setRole(e.target.value)} required />
          <Select
            label="Department"
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            options={[
              { label: "Administration", value: "Administration" },
              { label: "Library & Ops", value: "Library & Ops" },
              { label: "Transport", value: "Transport" },
              { label: "Science Lab", value: "Science Lab" },
              { label: "Campus Safety", value: "Campus Safety" },
            ]}
          />
          <Button type="submit" variant="primary" className="w-full">
            Save Staff Member
          </Button>
        </form>
      </Modal>
    </>
  );
}
