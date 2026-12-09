'use client';
import type { Person } from '@small-web/shared';
import Menu, { MenuItem, MenuDivider } from './ui/Menu';
import Avatar from './ui/Avatar';
import Icon from './ui/Icon';

/** Chrome-style profile button: who is browsing, switch person, add a person. */
export default function ProfileMenu({ people, person, onSwitch, onAdd }: {
  people: Person[]; person?: Person; onSwitch: (id: string) => void; onAdd: () => void;
}) {
  return (
    <Menu label={person ? `Browsing as ${person.name}` : 'Choose who is browsing'} trigger={<Avatar name={person?.name ?? '?'} size={28} />}>
      {(close) => (
        <>
          <div className="menu-head">Browsing as</div>
          {people.map((p) => (
            <MenuItem key={p.id} checked={p.id === person?.id} icon={<Avatar name={p.name} size={20} />} onClick={() => { onSwitch(p.id); close(); }}>
              {p.name}
              {p.id === person?.id && <span className="menu-check"><Icon name="check" size={16} /></span>}
            </MenuItem>
          ))}
          <MenuDivider />
          <MenuItem icon={<Icon name="plus" />} onClick={() => { onAdd(); close(); }}>Add a person</MenuItem>
        </>
      )}
    </Menu>
  );
}
