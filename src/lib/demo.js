export const DEMO = {
  pin: '1234',
  studentMatric: '230591001',
  lecturerId: 'LASU/CSC/0142',
  lookupMatrics: ['230591001', '230591002', '230591003'],
};

export const COURSES = [
  { code: 'CSC333', title: 'Software Engineering', held: 8, attend: { '230591001': 8, '230591002': 5, '230591003': 3, '230591005': 6 } },
  { code: 'CSC211', title: 'Computer Programming II', held: 6, attend: { '230591001': 5, '230591004': 4, '230591005': 6 } },
  { code: 'CSC301', title: 'Operating Systems', held: 5, attend: { '230591002': 2, '230591004': 4, '230591005': 3 } },
  { code: 'MTH201', title: 'Mathematical Methods', held: 4, attend: { '230591003': 1, '230591005': 3 } },
];

export const STUDENTS = [
  { matric: '230591001', name: 'Adaeze Okonkwo', courses: ['CSC333', 'CSC211'] },
  { matric: '230591002', name: 'Chinedu Balogun', courses: ['CSC333', 'CSC301'] },
  { matric: '230591003', name: 'Fatima Yusuf', courses: ['CSC333', 'MTH201'] },
  { matric: '230591004', name: 'Ibrahim Lawal', courses: ['CSC211', 'CSC301'] },
  { matric: '230591005', name: 'Ngozi Eze', courses: ['CSC333', 'CSC211', 'CSC301', 'MTH201'] },
];

export const LECTURER = {
  id: DEMO.lecturerId,
  name: 'Dr. Amaka Nwosu',
};
