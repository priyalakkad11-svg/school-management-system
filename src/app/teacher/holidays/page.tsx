import { HolidaysView } from "@/components/templates/HolidaysView";
import { HolidayService } from "@/services/school.service";

export const dynamic = "force-dynamic";

export default async function TeacherHolidaysPage() {
  const holidays = await HolidayService.list();
  return <HolidaysView portal="teacher" initialHolidays={holidays} />;
}
