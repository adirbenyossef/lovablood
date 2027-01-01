// The same rows and changes as apps/table/app.blood.
const FIRST = ['Ada', 'Grace', 'Edsger', 'Barbara', 'Alan', 'Radia', 'Donald', 'Frances'], LAST = ['Lovelace', 'Hopper', 'Dijkstra', 'Liskov', 'Turing', 'Perlman', 'Knuth', 'Allen'], SHOWS = ['Evening tour', 'Matinee', 'Closing night', 'Workshop']
export const row = i => ({ id: 10000 + i, customer: `${FIRST[i % 8]} ${LAST[((i / 8 | 0) + i) % 8]}`, show: SHOWS[i % 4], seat: i % 240 + 1, cents: 1800 + i % 5 * 450, paid: i % 6 !== 0 })
export const N = 10000
export const BAR = [['fill', 'Fill'], ['insert', 'Insert'], ['reverse', 'Reverse'], ['swap', 'Swap'], ['cell', 'Cell'], ['clear', 'Clear']]
